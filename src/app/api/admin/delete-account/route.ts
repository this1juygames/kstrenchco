import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: callerProfile } = await supabase
      .from('profiles')
      .select('role, org_id')
      .eq('id', user.id)
      .single()

    const callerRole = (callerProfile?.role || '').toLowerCase()
    if (callerRole !== 'admin' && callerRole !== 'internal_admin') {
      return NextResponse.json({ error: 'Admin privileges required' }, { status: 403 })
    }

    const body = await request.json()
    const orgId = typeof body?.orgId === 'string' ? body.orgId.trim() : ''

    if (!orgId) {
      return NextResponse.json({ error: 'Missing orgId' }, { status: 400 })
    }

    if (callerProfile?.org_id === orgId) {
      return NextResponse.json(
        { error: 'You cannot delete your own Admin organization.' },
        { status: 400 }
      )
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    // Use Service Role client when configured so auth.users logins are also purged
    const db = serviceRoleKey
      ? createAdminClient(supabaseUrl, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : supabase

    // 1. Find all user profiles attached to this organization
    const { data: orgProfiles } = await db
      .from('profiles')
      .select('id, role')
      .eq('org_id', orgId)

    const userIdsToDelete = (orgProfiles || [])
      .filter((p) => p.id !== user.id)
      .map((p) => p.id)

    // 2. Unassign any jobs tied to this organization so jobs are preserved as Open
    await db
      .from('jobs')
      .update({ assigned_org_id: null, status: 'Open' })
      .eq('assigned_org_id', orgId)

    // 3. Remove dependent records and the organization
    await db.from('compliance_docs').delete().eq('org_id', orgId)
    await db.from('job_bids').delete().eq('org_id', orgId)
    await db.from('invoices').delete().eq('org_id', orgId)
    await db.from('profiles').delete().eq('org_id', orgId)

    const { error: orgDeleteError } = await db
      .from('organizations')
      .delete()
      .eq('id', orgId)

    if (orgDeleteError) {
      return NextResponse.json(
        { error: `Could not delete organization: ${orgDeleteError.message}` },
        { status: 500 }
      )
    }

    // 4. Delete Auth users if Service Role Key is available
    let authUsersDeleted = 0
    if (serviceRoleKey) {
      const adminAuthClient = createAdminClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
      for (const uid of userIdsToDelete) {
        const { error: delUserErr } = await adminAuthClient.auth.admin.deleteUser(uid)
        if (!delUserErr) authUsersDeleted++
      }
    }

    return NextResponse.json({
      success: true,
      authUsersDeleted,
      serviceRoleConfigured: Boolean(serviceRoleKey),
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
