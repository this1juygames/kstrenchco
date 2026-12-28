export const JOB_PACKETS_BUCKET = 'job-packets'

export type JobPacketShareKind = 'selected_pages' | 'full_file'

export type JobPacketRecipientType =
  | 'worker'
  | 'crew'
  | 'org'
  | 'all_assigned'

export interface JobPacketFile {
  id: string
  job_id: string
  folder_path: string
  file_name: string
  storage_path: string
  mime_type: string
  file_size: number
  page_count: number | null
  revision: number
  uploaded_by: string | null
  created_at: string
  updated_at: string
}

export interface JobPacketShare {
  id: string
  job_id: string
  source_file_id: string | null
  label: string
  notes: string | null
  share_kind: JobPacketShareKind
  selected_pages: number[] | null
  storage_path: string
  mime_type: string
  file_size: number
  page_count: number
  revision: number
  shared_by: string | null
  created_at: string
  updated_at: string
}

export interface JobPacketRecipient {
  id: string
  share_id: string
  job_id: string
  recipient_type: JobPacketRecipientType
  worker_id: string | null
  profile_id: string | null
  crew_id: string | null
  org_id: string | null
  created_at: string
}

export interface QueuedLocalFile {
  id: string
  file: File
  folderPath: string
  fileName: string
  mimeType: string
  status: 'queued' | 'uploading' | 'done' | 'error'
  progress: number
  error?: string
}

export interface ViewerTarget {
  title: string
  subtitle?: string
  signedUrl: string
  mimeType: string
  fileName: string
  initialPage?: number
  pageCount?: number | null
}