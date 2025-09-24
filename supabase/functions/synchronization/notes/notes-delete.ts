import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

export async function handleNoteDelete(
  req: Request,
  supabase: SupabaseClient,
): Promise<Response> {
  try {
    const url = new URL(req.url);
    const pathParts = url.pathname.split("/");
    const noteId = pathParts[pathParts.length - 1];

    // Validate note ID
    if (!noteId || isNaN(Number(noteId))) {
      return new Response(
        JSON.stringify({
          error: "Invalid note ID provided",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Check if note exists before deletion
    const { data: existingNote, error: fetchError } = await supabase
      .from("notes")
      .select("id, title")
      .eq("id", Number(noteId))
      .single();

    if (fetchError || !existingNote) {
      return new Response(
        JSON.stringify({
          error: "Note not found",
          details: fetchError?.message || "No note exists with the provided ID",
        }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Delete the note
    const now = new Date().toUTCString();
    const { error: deleteError } = await supabase
      .from("notes")
      .update({ is_deleted: 1, updated_at: now })
      .eq("id", parseInt(noteId));

    if (deleteError) {
      console.error("Error deleting note:", deleteError);
      return new Response(
        JSON.stringify({
          error: "Failed to delete note",
          details: deleteError.message,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    return new Response(
      JSON.stringify({
        message: "NOTE_IS_DELETED_SUCCESSFULLY",
        deleted_note: {
          id: Number(noteId),
          title: existingNote.title,
        },
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error in handleNoteDelete:", error);
    return new Response(
      JSON.stringify({
        error: "Failed to delete note",
        details: error.message,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
}
