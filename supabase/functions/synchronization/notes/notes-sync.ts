import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

interface NotesSyncRequest {
  notes: ClientNote[];
}

interface ClientNote {
  client_id: number;
  remote_id: number | null;
  title: string;
  content: string;
  category_id: number;
  is_deleted: number;
  updated_at: string;
  created_at: string;
}

interface RemoteNoteIdIsNotProvidedResponse {
  state: "NOTE_ID_IS_NOT_PROVIDED";
  message?: string;
  client_id: number;
  remote_id: number | null;
}

interface RemoteNoteIdIsNotValidResponse {
  state: "NOTE_ID_IS_NOT_VALID";
  client_id: number;
  remote_id: number;
}

interface ErrorIsOccuredResponse {
  state: "AN_ERROR_OCCURRED_IN_THIS_NOTE";
  errorMessage: string;
  client_id: number;
  remote_id: number;
}

interface NoteIsNotFoundInRemoteResponse {
  state: "NOTE_IS_NOT_FOUND_IN_THE_REMOTE";
  client_id: number;
  remote_id: number;
  title: string;
}

interface NotesHaveSameTimesResponse {
  state: "NOTE_IN_THE_REMOTE_IS_THE_SAME";
  client_id: number;
  remote_id: number;
}

interface RemoteNoteIsNewerResponse {
  state: "NOTE_IN_THE_REMOTE_IS_NEWER";
  message?: string;
  client_id: number;
  remote_id: number;
  title: string;
  content: string;
  category_id: number | null;
  is_deleted: number;
  updated_at: string;
  created_at: string;
}

interface RemoteNoteIsDeprecatedResponse {
  state: "NOTE_IN_THE_REMOTE_IS_DEPRECATED";
  message?: string;
  client_id: number;
  remote_id: number;
}

type NoteResponse =
  | RemoteNoteIdIsNotProvidedResponse
  | RemoteNoteIdIsNotValidResponse
  | ErrorIsOccuredResponse
  | NoteIsNotFoundInRemoteResponse
  | NotesHaveSameTimesResponse
  | RemoteNoteIsNewerResponse
  | RemoteNoteIsDeprecatedResponse;

interface NotesResponseSucceed {
  state: "NOTES_HAVE_SYNCED";
  notes: NoteResponse[];
}

interface NotesResponseFailed {
  state: "NOTES_SYNC_IS_FAILED";
  errorMessage: string;
}

export async function handleSyncNotes(
  req: Request,
  supabase: SupabaseClient,
): Promise<Response> {
  try {
    const requestData: NotesSyncRequest = await req.json();
    const notesResponse: NoteResponse[] = [];

    for (let i = 0; i < requestData.notes.length; i++) {
      const clientNote: ClientNote = requestData.notes[i];

      // In case either the note's id is null or any falsy value
      if (!clientNote.remote_id) {
        const noteResponse: RemoteNoteIdIsNotProvidedResponse = {
          state: "NOTE_ID_IS_NOT_PROVIDED",
          client_id: clientNote.client_id,
          remote_id: null,
        };

        // Then create a new note
        const { data: newNote, error: createError } = await _handleCreateNote(
          supabase,
          {
            title: clientNote.title,
            content: clientNote.content,
            category_id: clientNote.category_id,
            is_deleted: clientNote.is_deleted,
            created_at: new Date(clientNote.created_at),
            updated_at: new Date(clientNote.updated_at),
          },
        );

        if (createError) {
          noteResponse.message = "An error occured when createing this note.";
        } else {
          noteResponse.message = "The note in the remote has created.";
          noteResponse.remote_id = newNote.id;
        }

        notesResponse.push(noteResponse);
        continue;
      }

      // In case if the note's id is not a numeric value
      if (clientNote.remote_id && !(typeof clientNote.remote_id === "number")) {
        const noteResponse: RemoteNoteIdIsNotValidResponse = {
          state: "NOTE_ID_IS_NOT_VALID",
          client_id: clientNote.client_id,
          remote_id: clientNote.remote_id,
        };
        notesResponse.push(noteResponse);
      }

      const { data: remoteNote, error: fetchError } = await _handleFetchNote(
        supabase,
        clientNote.remote_id,
      );

      // In case if an error occured while handling this note
      if (fetchError) {
        const noteResponse: ErrorIsOccuredResponse = {
          state: "AN_ERROR_OCCURRED_IN_THIS_NOTE",
          errorMessage: fetchError.message,
          client_id: clientNote.client_id,
          remote_id: clientNote.remote_id,
        };
        notesResponse.push(noteResponse);
      }

      // In case if the note is not found in the remote
      if (!remoteNote) {
        const noteResponse: NoteIsNotFoundInRemoteResponse = {
          state: "NOTE_IS_NOT_FOUND_IN_THE_REMOTE",
          client_id: clientNote.client_id,
          remote_id: clientNote.remote_id,
          title: clientNote.title,
        };
        notesResponse.push(noteResponse);
        continue;
      }

      // Convert both timestamps to UTC for fair comparison
      const clientUpdatedAt = new Date(clientNote.updated_at); // The updated_at in the client database is guaranteed
      const remoteUpdatedAt = new Date(remoteNote.updated_at); // The updated_at in the remote database is guaranteed

      // Add small tolerance (e.g., 1 second) to handle minor timing differences
      const timeDifferenceMs = Math.abs(
        remoteUpdatedAt.getTime() - clientUpdatedAt.getTime(),
      );
      const toleranceMs = 1000; // 1 second tolerance

      if (timeDifferenceMs <= toleranceMs) { // Timestamps are essentially the same
        const noteResponse: NotesHaveSameTimesResponse = {
          state: "NOTE_IN_THE_REMOTE_IS_THE_SAME",
          client_id: clientNote.client_id,
          remote_id: clientNote.remote_id,
        };
        notesResponse.push(noteResponse);
      } else if (remoteUpdatedAt > clientUpdatedAt) { // Remote version is newer: Give the newer note
        const noteResponse: RemoteNoteIsNewerResponse = {
          state: "NOTE_IN_THE_REMOTE_IS_NEWER",
          client_id: clientNote.client_id,
          remote_id: remoteNote.id,
          title: remoteNote.title,
          content: remoteNote.content,
          category_id: remoteNote.category_id,
          is_deleted: remoteNote.is_deleted ? 1 : 0,
          created_at: remoteNote.created_at,
          updated_at: remoteNote.updated_at,
        };
        notesResponse.push(noteResponse);
      } else { // Remote version is deprecated: Update it with the client's note
        const noteResponse: RemoteNoteIsDeprecatedResponse = {
          state: "NOTE_IN_THE_REMOTE_IS_DEPRECATED",
          client_id: clientNote.client_id,
          remote_id: clientNote.remote_id,
        };

        // Update the note
        const { error: updateError } = await _handleUpdateNote(
          supabase,
          remoteNote.id,
          {
            title: clientNote.title,
            content: clientNote.content,
            category_id: clientNote.category_id,
            is_deleted: clientNote.is_deleted,
            updated_at: clientUpdatedAt,
          },
        );

        if (updateError) {
          noteResponse.message = "An error occured when updating the note.";
        } else {
          noteResponse.message = "The note in the remote has updated.";
        }

        notesResponse.push(noteResponse);
      }
    }

    const response: NotesResponseSucceed = {
      state: "NOTES_HAVE_SYNCED",
      notes: notesResponse,
    };
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in handleSyncFetch:", error);
    const response: NotesResponseFailed = {
      state: "NOTES_SYNC_IS_FAILED",
      errorMessage: error.message,
    };
    return new Response(JSON.stringify(response), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

async function _handleCreateNote(
  supabase: SupabaseClient,
  noteData: {
    title: string;
    content: string;
    category_id: number;
    is_deleted: number;
    created_at: Date;
    updated_at: Date;
  },
) {
  try {
    return await supabase
      .from("notes")
      .insert(noteData)
      .select()
      .single();
  } catch (error) {
    console.error("Error creating note:", error);
    throw error;
  }
}

async function _handleFetchNote(supabase: SupabaseClient, id: number) {
  try {
    const { data, error } = await supabase
      .from("notes")
      .select("*")
      .eq("id", id)
      .eq("is_deleted", 0)
      .single();

    if (error && error.code === "PGRST116") {
      // PGRST116 = no rows found
      return { data: null, error: null };
    }
    
    return { data, error };
  } catch (error) {
    console.error("Error fetching note:", error);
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
    updated_at: Date;
  },
) {
  try {
    return await supabase
      .from("notes")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();
  } catch (error) {
    console.error("Error updating note:", error);
    throw error;
  }
}
