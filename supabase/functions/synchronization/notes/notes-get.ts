import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../index.ts'

export async function handleFetchNotes(req: Request, supabase: SupabaseClient): Promise<Response> {
  try {
    // Fetch all notes with their categories in a single query
    let { data: notes, error } = await supabase
      .from('notes')
      .select(`
        *,
        categories (name, order_index)
      `)
      .neq('is_deleted', 1)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return new Response(
        JSON.stringify({
          error: "Database error",
          details: error.message
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    // Transform the data structure
    const transformedNotes = notes?.map(note => {
      const transformedNote = {
        ...note,
        remote_id: note.id,
        remote_category_id: note.category_id,
        remote_category_name: note.categories?.name || null,
        remote_category_order_index: note.categories?.order_index || null
      };
      
      // Remove the original fields
      delete transformedNote.id;
      delete transformedNote.category_id;
      delete transformedNote.categories;
      
      return transformedNote;
    }) || [];

    return new Response(
      JSON.stringify({
        message: "Notes fetched successfully",
        total_notes: transformedNotes.length,
        notes: transformedNotes
      }),
      { 
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );

  } catch (error) {
    console.error('Error in handleSyncFetchAll:', error);
    return new Response(
      JSON.stringify({
        error: "Failed to fetch all notes",
        details: error.message
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  }
}