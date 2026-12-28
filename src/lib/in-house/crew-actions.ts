import type { SupabaseClient } from '@supabase/supabase-js'
import type { InHouseCrew, InHouseWorker } from '@/types/in-house'

export type CrewWriteResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; archivedCrew?: InHouseCrew }

export type SmartDeleteCrewResult =
  | { ok: true; mode: 'archived' | 'deleted'; usageCount: number; message: string }
  | { ok: false; error: string }

async function getAuthorMeta(supabase: SupabaseClient): Promise<{
  authorId: string | null
  authorName: string | null
}> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { authorId: null, authorName: null }

  const { data: prof } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', user.id)
    .maybeSingle()

  return {
    authorId: user.id,
    authorName: prof?.full_name || prof?.email || user.email || null,
  }
}

export async function appendAutoLogForJob(
  supabase: SupabaseClient,
  jobId: string,
  content: string
): Promise<void> {
  const clean = content.trim()
  if (!clean) return
  const { authorId, authorName } = await getAuthorMeta(supabase)

  const { error } = await supabase.from('job_note_entries').insert({
    job_id: jobId,
    content: clean,
    author_id: authorId,
    author_name: authorName,
    entry_type: 'system',
  })

  if (error && /entry_type/i.test(error.message)) {
    await supabase.from('job_note_entries').insert({
      job_id: jobId,
      content: `[Auto Log] ${clean}`,
      author_id: authorId,
      author_name: authorName,
    })
  }
}

export async function appendAutoLogForActiveCrewJobs(
  supabase: SupabaseClient,
  crewId: string,
  content: string
): Promise<void> {
  const [daysRes, memRes] = await Promise.all([
    supabase
      .from('job_crew_days')
      .select('id, job_id, source_crew_id')
      .eq('source_crew_id', crewId),
    supabase
      .from('job_crew_day_members')
      .select('job_crew_day_id')
      .eq('source_crew_id', crewId)
      .is('released_at', null),
  ])

  const jobIds = new Set<string>()
  for (const d of daysRes.data || []) {
    if (d.job_id) jobIds.add(d.job_id as string)
  }

  const memDayIds = Array.from(
    new Set((memRes.data || []).map((m) => m.job_crew_day_id as string).filter(Boolean))
  )
  if (memDayIds.length > 0) {
    const { data: extraDays } = await supabase
      .from('job_crew_days')
      .select('job_id')
      .in('id', memDayIds)
    for (const d of extraDays || []) {
      if (d.job_id) jobIds.add(d.job_id as string)
    }
  }

  if (jobIds.size === 0) return

  const { data: jobRows } = await supabase
    .from('jobs')
    .select('id, status')
    .in('id', Array.from(jobIds))

  const activeJobIds = (jobRows || [])
    .filter((j) => j.status !== 'Completed' && j.status !== 'Finished')
    .map((j) => j.id as string)

  await Promise.all(activeJobIds.map((jid) => appendAutoLogForJob(supabase, jid, content)))
}

export async function createCrew(
  supabase: SupabaseClient,
  rawName: string,
  description?: string | null
): Promise<CrewWriteResult<InHouseCrew>> {
  const cleanName = rawName.trim().replace(/\s+/g, ' ')
  if (!cleanName) return { ok: false, error: 'Please enter a crew name.' }

  const { data: existingAll, error: checkErr } = await supabase
    .from('in_house_crews')
    .select('*')

  if (checkErr) return { ok: false, error: checkErr.message }

  const match = ((existingAll || []) as InHouseCrew[]).find(
    (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (match) {
    if (!match.is_active) {
      return {
        ok: false,
        error: `"${match.name}" is currently archived. Restore it to keep its history intact.`,
        archivedCrew: match,
      }
    }
    return { ok: false, error: `A crew named "${match.name}" already exists.` }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data, error } = await supabase
    .from('in_house_crews')
    .insert({
      name: cleanName,
      description: description?.trim() || null,
      is_active: true,
      created_by: user?.id || null,
    })
    .select('*')
    .single()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Could not create crew.' }
  }

  return { ok: true, data: data as InHouseCrew }
}

export async function restoreCrew(
  supabase: SupabaseClient,
  crewId: string
): Promise<CrewWriteResult<InHouseCrew>> {
  const { data, error } = await supabase
    .from('in_house_crews')
    .update({ is_active: true })
    .eq('id', crewId)
    .select('*')
    .single()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Could not restore crew.' }
  }

  return { ok: true, data: data as InHouseCrew }
}

export async function renameCrew(
  supabase: SupabaseClient,
  crewId: string,
  oldName: string,
  rawNextName: string
): Promise<CrewWriteResult<InHouseCrew>> {
  const cleanName = rawNextName.trim().replace(/\s+/g, ' ')
  if (!cleanName) return { ok: false, error: 'Crew name cannot be blank.' }
  if (cleanName === oldName.trim()) {
    return { ok: false, error: 'Enter a different name to rename this crew.' }
  }

  const { data: existingAll, error: checkErr } = await supabase
    .from('in_house_crews')
    .select('id, name, is_active')

  if (checkErr) return { ok: false, error: checkErr.message }

  const conflict = (existingAll || []).find(
    (c) =>
      c.id !== crewId &&
      String(c.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  )
  if (conflict) {
    return {
      ok: false,
      error: conflict.is_active
        ? `Another crew is already named "${conflict.name}".`
        : `An archived crew already uses "${conflict.name}". Pick a different name or restore it.`,
    }
  }

  const { data, error } = await supabase
    .from('in_house_crews')
    .update({ name: cleanName })
    .eq('id', crewId)
    .select('*')
    .single()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Could not rename crew.' }
  }

  await appendAutoLogForActiveCrewJobs(
    supabase,
    crewId,
    `Crew renamed: "${oldName}" → "${cleanName}"`
  )

  return { ok: true, data: data as InHouseCrew }
}

export async function smartDeleteCrew(
  supabase: SupabaseClient,
  crewId: string,
  crewName?: string
): Promise<SmartDeleteCrewResult> {
  const label = crewName || 'Crew'
  const [daysCountRes, memCountRes] = await Promise.all([
    supabase
      .from('job_crew_days')
      .select('id', { count: 'exact', head: true })
      .eq('source_crew_id', crewId),
    supabase
      .from('job_crew_day_members')
      .select('id', { count: 'exact', head: true })
      .eq('source_crew_id', crewId),
  ])

  if (daysCountRes.error) return { ok: false, error: daysCountRes.error.message }
  if (memCountRes.error) return { ok: false, error: memCountRes.error.message }

  const usageCount = (daysCountRes.count ?? 0) + (memCountRes.count ?? 0)

  if (usageCount > 0) {
    const { error: archErr } = await supabase
      .from('in_house_crews')
      .update({ is_active: false })
      .eq('id', crewId)
    if (archErr) return { ok: false, error: archErr.message }

    await appendAutoLogForActiveCrewJobs(
      supabase,
      crewId,
      `Crew archived: "${label}" (removed from picker; job history preserved)`
    )

    return {
      ok: true,
      mode: 'archived',
      usageCount,
      message: `"${label}" archived — hidden from picker and preserved on all past job history.`,
    }
  }

  const { error: delErr } = await supabase.from('in_house_crews').delete().eq('id', crewId)
  if (delErr) {
    // Fallback if a job referenced this crew concurrently (ON DELETE RESTRICT = 23503)
    if (delErr.code === '23503') {
      const { error: archErr } = await supabase
        .from('in_house_crews')
        .update({ is_active: false })
        .eq('id', crewId)
      if (archErr) return { ok: false, error: archErr.message }

      await appendAutoLogForActiveCrewJobs(
        supabase,
        crewId,
        `Crew archived: "${label}" (removed from picker; job history preserved)`
      )

      return {
        ok: true,
        mode: 'archived',
        usageCount: 1,
        message: `"${label}" archived — hidden from picker and preserved on all past job history.`,
      }
    }
    return { ok: false, error: delErr.message }
  }

  return {
    ok: true,
    mode: 'deleted',
    usageCount: 0,
    message: `"${label}" deleted (no job history existed).`,
  }
}

export async function addWorkerToCrew(
  supabase: SupabaseClient,
  crewId: string,
  workerId: string,
  options?: { isForeman?: boolean; crewRole?: string | null }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const isForeman = Boolean(options?.isForeman)
  const crewRole = options?.crewRole?.trim() || (isForeman ? 'Foreman' : 'Crew Hand')

  const { error } = await supabase.from('in_house_crew_members').upsert(
    {
      crew_id: crewId,
      worker_id: workerId,
      is_foreman: isForeman,
      crew_role: crewRole,
    },
    { onConflict: 'crew_id,worker_id' }
  )

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function removeWorkerFromCrew(
  supabase: SupabaseClient,
  crewId: string,
  workerId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase
    .from('in_house_crew_members')
    .delete()
    .eq('crew_id', crewId)
    .eq('worker_id', workerId)

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function setCrewMemberRole(
  supabase: SupabaseClient,
  crewId: string,
  workerId: string,
  isForeman: boolean,
  crewRole?: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const nextRole = crewRole?.trim() || (isForeman ? 'Foreman' : 'Crew Hand')
  const { error } = await supabase
    .from('in_house_crew_members')
    .update({
      is_foreman: isForeman,
      crew_role: nextRole,
    })
    .eq('crew_id', crewId)
    .eq('worker_id', workerId)

  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function quickAddWorker(
  supabase: SupabaseClient,
  input: { firstName: string; lastName: string; roleTitle?: string | null }
): Promise<CrewWriteResult<InHouseWorker>> {
  const first = input.firstName.trim()
  const last = input.lastName.trim()
  if (!first) return { ok: false, error: 'First name is required.' }
  const fullName = [first, last].filter(Boolean).join(' ').replace(/\s+/g, ' ')

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data, error } = await supabase
    .from('in_house_workers')
    .insert({
      first_name: first,
      last_name: last || null,
      full_name: fullName,
      email: null,
      phone_numbers: [],
      role_title: input.roleTitle?.trim() || null,
      worker_type: 'TBD',
      profile_id: null,
      is_active: true,
      created_by: user?.id || null,
    })
    .select('*')
    .single()

  if (error || !data) {
    return { ok: false, error: error?.message || 'Could not add worker.' }
  }

  return { ok: true, data: data as InHouseWorker }
}
