import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

interface Note {
  id: number;
  title: string;
  content: string;
  category_id: number;
  is_deleted: number;
  updated_at: string;
  created_at: string;
  categories: { name: string; order_index: number };
}

interface NoteResponse {
  remote_id: number;
  title: string;
  content: string;
  is_deleted: number;
  created_at: string;
  updated_at: string;
  remote_category_id?: number;
  remote_category_name?: string;
  remote_category_order_index?: number;
}

export async function handleFetchNotes(
  req: Request,
  supabase: SupabaseClient,
): Promise<Response> {
  try {
    const url = new URL(req.url);
    const exceptsString: string | null = url.searchParams.get("excepts");

    const filterBuilder = supabase
      .from("notes")
      .select(`
        *,
        categories (name, order_index)
      `)
      .eq("is_deleted", 0)
      .order("updated_at", { ascending: false });

    if (exceptsString) {
      filterBuilder.not("id", "in", `(${exceptsString})`);
    }

    const { data: notes, error } = await filterBuilder;

    if (error) {
      console.error("Database error:", error);
      return new Response(
        JSON.stringify({
          error: "Database error",
          details: error.message,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Transform the data structure
    const noteResponses = notes!.map((note: Note) => {
      const noteResponse: NoteResponse = {
        remote_id: note.id,
        title: note.title,
        content: note.content,
        is_deleted: note.is_deleted,
        created_at: note.created_at,
        updated_at: note.updated_at,
        remote_category_id: note.category_id,
        remote_category_name: note.categories?.name,
        remote_category_order_index: note.categories?.order_index,
      };
      return noteResponse;
    });

    return new Response(
      JSON.stringify({
        message: "Notes fetched successfully",
        total_notes: noteResponses.length,
        notes: noteResponses,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error in handleSyncFetchAll:", error);
    return new Response(
      JSON.stringify({
        error: "Failed to fetch all notes",
        details: error.message,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
}
