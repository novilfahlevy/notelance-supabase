import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../index.ts'

interface NotesSyncRequest {
    notes: ClientNote[];
}

interface ClientNote {
    id: string;
    remote_id: string;
    title: string;
    content: string;
    category_id: string;
    is_deleted: number;
    updated_at: string;
    created_at: string;
}

interface RemoteNote {
    id: string;
    title: string;
    content: string;
    category_id: string;
    is_deleted: number;
    updated_at: string;
    created_at: string;
}

interface RemoteNoteIdIsNotProvidedResponse {
    state: 'NOTE_ID_IS_NOT_PROVIDED';
    message?: string;
    id: string;
    remoteId?: string;
    title?: string;
    content?: string;
    category_id?: string;
    is_deleted?: number;
    updated_at?: string;
    created_at?: string;
}

interface RemoteNoteIdIsNotValidResponse {
    state: 'NOTE_ID_IS_NOT_VALID';
    id: string;
    remote_id: string;
}

interface ErrorIsOccuredResponse {
    state: 'AN_ERROR_OCCURED_IN_THIS_NOTE';
    errorMessage: string;
    id: string;
    remote_id: string;
}

interface NoteIsNotFoundInRemote {
    state: 'NOTE_IS_NOT_FOUND_IN_THE_REMOTE';
    id: string;
    remote_id: string;
    title: string;
}

interface NotesHaveSameTimesResponse {
    state: 'NOTE_IN_THE_REMOTE_IS_THE_SAME';
    id: string;
    remote_id: string;
}

interface RemoteNoteIsNewerResponse {
    state: 'NOTE_IN_THE_REMOTE_IS_NEWER';
    message?: string;
    id: string;
    remote_id?: string;
    title: string;
    content: string;
    category_id: string;
    is_deleted: number;
    updated_at: string;
    created_at: string;
}

interface RemoteNoteIsDeprecatedResponse {
    state: 'NOTE_IN_THE_REMOTE_IS_DEPRECATED';
    message?: string
    id: string;
    remote_id: string;
}

type NoteResponse =
    | RemoteNoteIdIsNotProvidedResponse
    | RemoteNoteIdIsNotValidResponse
    | ErrorIsOccuredResponse
    | NoteIsNotFoundInRemote
    | NotesHaveSameTimesResponse
    | RemoteNoteIsNewerResponse
    | RemoteNoteIsDeprecatedResponse;

interface NotesResponseSucceed {
    state: 'NOTES_HAVE_SYNCED';
    notes: NoteResponse[];
}

interface NotesResponseFailed {
    state: 'NOTES_SYNC_IS_FAILED';
    errorMessage: string;
}

export async function handleSyncNotes(req: Request, supabase: SupabaseClient): Promise<Response> {
  try {
    const requestData: NotesSyncRequest = await req.json();
    const notesResponse: NoteResponse[] = [];

    for (let i = 0; i < requestData.notes.length; i++) {
        const clientNote: ClientNote = requestData.notes[i];

        // In case either the note's id is null or any falsy value
        if (!clientNote.remote_id) {
            const noteResponse: RemoteNoteIdIsNotProvidedResponse = {
                state: 'NOTE_ID_IS_NOT_PROVIDED',
                id: clientNote.id
            }

            const noteData = { ...clientNote } as any
            delete noteData.id
            delete noteData.remote_id

            // Then create a new note
            const { data: newNote, error: createError } = await _handleCreateNote(supabase, noteData)

            if (createError) {
                noteResponse.message = 'An error occured when createing this note.'
            } else {
                noteResponse.message = 'The note in the remote has created.'
                noteResponse.id = clientNote.id
                noteResponse.remoteId = newNote.id
            }

            notesResponse.push(noteResponse)
            continue
        }

        // In case if the note's id is not a numeric value
        if (!(typeof clientNote.remote_id === 'number' || isNumericString(clientNote.remote_id))) {
            const noteResponse: RemoteNoteIdIsNotValidResponse = {
                state: 'NOTE_ID_IS_NOT_VALID',
                id: clientNote.id,
                remote_id: clientNote.remote_id
            }
            notesResponse.push(noteResponse)
        }

        const { data: remoteNote, error: fetchError }: { data: RemoteNote, error: any } = await _handleFetchNote(supabase, parseInt(clientNote.remote_id))

        // In case if an error occured while handling this note
        if (fetchError) {
            const noteResponse: ErrorIsOccuredResponse = {
                state: 'AN_ERROR_OCCURED_IN_THIS_NOTE',
                errorMessage: fetchError.message,
                id: clientNote.id,
                remote_id: clientNote.remote_id
            }
            notesResponse.push(noteResponse)
        }

        // In case if the note is not found in the remote
        if (!remoteNote) {
            const noteResponse: NoteIsNotFoundInRemote = {
                state: 'NOTE_IS_NOT_FOUND_IN_THE_REMOTE',
                id: clientNote.id,
                remote_id: clientNote.remote_id,
                title: clientNote.title
            }
            notesResponse.push(noteResponse)
            continue
        }

        // Convert both timestamps to UTC for fair comparison
        const remoteUpdatedAt = toUTCDate(remoteNote.updated_at); // The updated_at in the remote database is guaranteed
        const clientUpdatedAt = clientNote.updated_at
            ? toUTCDate(clientNote.updated_at)
            : toUTCDate(clientNote.created_at!);

        // Add small tolerance (e.g., 1 second) to handle minor timing differences
        const timeDifferenceMs = Math.abs(remoteUpdatedAt.getTime() - clientUpdatedAt.getTime());
        const toleranceMs = 1000; // 1 second tolerance

        if (timeDifferenceMs <= toleranceMs) { // Timestamps are essentially the same
            const noteResponse: NotesHaveSameTimesResponse = {
                state: 'NOTE_IN_THE_REMOTE_IS_THE_SAME',
                id: clientNote.id,
                remote_id: clientNote.remote_id
            }
            notesResponse.push(noteResponse)
        } else if (remoteUpdatedAt > clientUpdatedAt) { // Remote version is newer: Give the newer note
            const noteResponse: RemoteNoteIsNewerResponse = { state: 'NOTE_IN_THE_REMOTE_IS_NEWER', ...remoteNote }
            noteResponse.id = clientNote.id
            noteResponse.remote_id = remoteNote.id
            noteResponse.is_deleted = remoteNote.is_deleted ? 1 : 0
            notesResponse.push(noteResponse)
        } else { // Remote version is deprecated: Update it with the client's note
            const noteResponse: RemoteNoteIsDeprecatedResponse = {
                state: 'NOTE_IN_THE_REMOTE_IS_DEPRECATED',
                id: clientNote.id,
                remote_id: clientNote.remote_id
            }

            // Update the note
            const { error: updateError } = await _handleUpdateNote(supabase, parseInt(remoteNote.id), {
                title: clientNote.title,
                content: clientNote.content,
                category_id: parseInt(clientNote.category_id),
                is_deleted: clientNote.is_deleted ? 1 : 0
            })

            if (updateError) {
                noteResponse.message = 'An error occured when updating the note.'
            } else {
                noteResponse.message = 'The note in the remote has updated.'
            }

            notesResponse.push(noteResponse)
        }
    }

    const response: NotesResponseSucceed = { state: 'NOTES_HAVE_SYNCED', notes: notesResponse };
    return new Response(JSON.stringify(response), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error: any) {
    console.error('Error in handleSyncFetch:', error);
    const response: NotesResponseFailed = { state: 'NOTES_SYNC_IS_FAILED', errorMessage: error.message }
    return new Response(JSON.stringify(response), { 
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
}

async function _handleCreateNote(
    supabase: SupabaseClient,
    noteData: {
        name: string;
        title: string;
        category_id: number;
        is_deleted: number;
        updated_at: string;
        created_at: string;
    }
) {
    try {
        const now = new Date().toUTCString()
        noteData.created_at = now
        noteData.updated_at = now
        return await supabase
            .from('notes')
            .insert(noteData)
            .select()
            .single();
    } catch (error) {
        console.error('Error creating note:', error);
        throw error;
    }
}

async function _handleFetchNote(supabase: SupabaseClient, id: number) {
    try {
        return await supabase
            .from('notes')
            .select('*')
            .eq('id', id)
            .single();
    } catch (error) {
        console.error('Error fetching note:', error);
        throw error;
    }
}

async function _handleUpdateNote(
    supabase: SupabaseClient,
    id: number,
    updateData: {
        title: string;
        content: string;
        category_id: number;
        is_deleted: number;
        created_at?: string;
        updated_at?: string;
    }
) {
    try {
        const now = new Date().toUTCString()
        updateData.created_at = now
        updateData.updated_at = now
        return await supabase
            .from('notes')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();
    } catch (error) {
        console.error('Error updating note:', error);
        throw error;
    }
}

// Helper function to ensure UTC comparison
function toUTCDate(dateString: string): Date {
  const date = new Date(dateString);
  // If the date string doesn't include timezone info, treat as UTC
  if (!dateString.includes('Z') && !dateString.includes('+') && !dateString.includes('-', 10)) {
    return new Date(dateString + 'Z');
  }
  return date;
}

// Helper function to check if a string only contains numeric values (0-9)
function isNumericString(value: String) {
  if (typeof value !== 'string') {
    return false;
  }
  return /^\d+$/.test(value);
}