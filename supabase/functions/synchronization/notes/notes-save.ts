import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../index.ts'

interface SaveNoteRequest {
  remote_id?: number | null;
  title: string;
  content?: string;
  remote_category_id?: number | null;
  created_at: string;
  updated_at: string;
}

export async function handleSaveNote(req: Request, supabase: SupabaseClient): Promise<Response> {
  try {
    const requestData: SaveNoteRequest = await req.json();
    
    // Validate required fields
    if (!requestData.title || requestData.title.trim() === '' || !requestData.created_at) {
      return new Response(
        JSON.stringify({
          message: "NOTE_CREATION_IS_FAILED",
          error: "The title and created_at of the note must be stated"
        }),
        { 
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    let noteId: number;
    const now = new Date().toISOString()

    if (requestData.remote_id) {
      // Update existing note
      const { data: updatedNote, error } = await supabase
        .from('notes')
        .update({
          title: requestData.title.trim(),
          content: requestData.content || '',
          category_id: requestData.remote_category_id,
          updated_at: now
        })
        .eq('id', requestData.remote_id)
        .select()
        .single();

      if (error) {
        console.error('Error updating note:', error);
        return new Response(
          JSON.stringify({
            message: "NOTE_UPDATE_IS_FAILED",
            error: error
          }),
          { 
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          }
        );
      }

      noteId = requestData.remote_id;
      
      return new Response(
        JSON.stringify({
          message: "NOTE_IS_SUCCESSFULLY_UPDATED",
          remote_id: noteId,
          title: updatedNote.title,
          content: updatedNote.content,
          category_id: updatedNote.category_id,
          created_at: updatedNote.created_at,
          updated_at: now
        }),
        { 
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    } else {
      // Insert new note
      const { data: newNote, error } = await supabase
        .from('notes')
        .insert({
          title: requestData.title.trim(),
          content: requestData.content || '',
          category_id: requestData.remote_category_id,
          created_at: requestData.created_at,
          updated_at: now
        })
        .select()
        .single();

      if (error) {
        console.error('Error inserting note:', error);
        return new Response(
          JSON.stringify({
            message: "NOTE_CREATION_IS_FAILED",
            error: error
          }),
          { 
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          }
        );
      }

      noteId = newNote.id;

      return new Response(
        JSON.stringify({
          message: "NOTE_IS_SUCCESSFULLY_SYNCED",
          remote_id: noteId,
          title: newNote.title,
          content: newNote.content,
          category_id: newNote.category_id,
          created_at: newNote.created_at,
          updated_at: now
        }),
        { 
          status: 201,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }
  } catch (error: any) {
    console.error('Error in handleAddNote:', error);
    return new Response(
      JSON.stringify({
        message: "NOTE_CREATION_IS_FAILED",
        error: error
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  }
}