import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

interface SaveNoteRequest {
  remote_id: number | null;
  title: string;
  content: string;
  remote_category_id: number | null;
  created_at: string;
  updated_at: string;
}

interface SaveNoteSuccessResponse {
  message: "NOTE_IS_SUCCESSFULLY_SYNCED";
  remote_id: number;
  title: string;
  content: string;
  category_id: number;
  created_at: string;
  updated_at: string;
}

interface SaveNotFailedResponse {
  message: "NOTE_CREATION_IS_FAILED";
  error: any;
}

export async function handleSaveNote(
  req: Request,
  supabase: SupabaseClient,
): Promise<Response> {
  try {
    const requestData: SaveNoteRequest = await req.json();

    // Validate required fields
    if (
      !requestData.title || requestData.title.trim() === "" ||
      !requestData.created_at
    ) {
      return new Response(
        JSON.stringify({
          message: "NOTE_CREATION_IS_FAILED",
          error: "The title and created_at of the note must be stated",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (requestData.remote_id) {
      // Update existing note
      const { data: updatedNote, error } = await supabase
        .from("notes")
        .update({
          title: requestData.title.trim(),
          content: requestData.content || "",
          category_id: requestData.remote_category_id,
          updated_at: requestData.updated_at,
        })
        .eq("id", requestData.remote_id)
        .select()
        .single();

      if (error) {
        console.error("Error updating note:", error);
        return new Response(
          JSON.stringify({
            message: "NOTE_UPDATE_IS_FAILED",
            error: error,
          }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      return new Response(
        JSON.stringify({
          message: "NOTE_IS_SUCCESSFULLY_UPDATED",
          remote_id: requestData.remote_id,
          title: updatedNote.title,
          content: updatedNote.content,
          remote_category_id: updatedNote.category_id,
          created_at: requestData.created_at,
          updated_at: requestData.updated_at,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    } else {
      // Insert new note
      const { data: newNote, error } = await supabase
        .from("notes")
        .insert({
          title: requestData.title.trim(),
          content: requestData.content || "",
          category_id: requestData.remote_category_id,
          created_at: requestData.created_at,
          updated_at: requestData.updated_at,
        })
        .select()
        .single();

      if (error) {
        console.error("Error inserting note:", error);
        return new Response(
          JSON.stringify({
            message: "NOTE_CREATION_IS_FAILED",
            error: error,
          }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      const response: SaveNoteSuccessResponse = {
        message: "NOTE_IS_SUCCESSFULLY_SYNCED",
        remote_id: newNote.id,
        title: newNote.title,
        content: newNote.content,
        category_id: newNote.category_id,
        created_at: requestData.created_at,
        updated_at: requestData.updated_at,
      };

      return new Response(JSON.stringify(response), {
        status: 201,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    console.error("Error in handleSaveNote:", error);
    const response: SaveNotFailedResponse = {
      message: "NOTE_CREATION_IS_FAILED",
      error: error,
    };
    return new Response(JSON.stringify(response), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}
