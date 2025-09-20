import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../index.ts'

export async function handleDeleteCategory(req: Request, supabase: SupabaseClient): Promise<Response> {
  try {
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/');
    const categoryId = pathParts[pathParts.length - 1];

    // Validate category ID
    if (!categoryId || isNaN(parseInt(categoryId))) {
      return new Response(
        JSON.stringify({
          error: "Invalid category ID provided"
        }),
        { 
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    const id = parseInt(categoryId);

    // Check if category exists and get its info
    const { data: existingCategory, error: fetchError } = await supabase
      .from('categories')
      .select('id, name')
      .eq('id', id)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.error('Error checking existing category:', fetchError);
      return new Response(
        JSON.stringify({
          message: "CATEGORY_CHECKING_IS_FAILED",
          error: fetchError
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    if (!existingCategory) {
      return new Response(
        JSON.stringify({
          message: "CATEGORY_NOT_FOUND",
          category_id: id
        }),
        { 
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    // Check if there are notes using this category
    const { data: notesUsingCategory, error: notesError } = await supabase
      .from('notes')
      .select('id')
      .eq('category_id', id)
      .limit(1);

    if (notesError) {
      console.error('Error checking notes with category:', notesError);
      return new Response(
        JSON.stringify({
          message: "NOTES_CHECKING_IS_FAILED",
          error: notesError
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    const hasNotes = notesUsingCategory && notesUsingCategory.length > 0;
    
    // Delete the category (notes will have their category_id set to null due to ON DELETE SET NULL)
    const { error: deleteError } = await supabase
      .from('categories')
      .update({ is_deleted: 1, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (deleteError) {
      console.error('Error deleting category:', deleteError);
      return new Response(
        JSON.stringify({
          message: "CATEGORY_DELETION_IS_FAILED",
          error: deleteError
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    return new Response(
      JSON.stringify({
        message: "CATEGORY_IS_DELETED_SUCCESSFULLY",
        category: existingCategory,
        notes_affected: hasNotes,
        info: hasNotes ? "Notes that used this category have been uncategorized" : "No notes were affected"
      }),
      { 
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );

  } catch (error) {
    console.error('Error deleting category:', error);
    return new Response(
      JSON.stringify({
        message: "CATEGORY_DELETION_IS_FAILED",
        error: error
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  }
}