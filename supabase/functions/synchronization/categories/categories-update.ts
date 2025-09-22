import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../index.ts'

interface UpdateCategoryRequest {
  name?: string;
  order_index?: number;
  updated_at: string;
}

export async function handleUpdateCategory(req: Request, supabase: SupabaseClient): Promise<Response> {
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
    const requestData: UpdateCategoryRequest = await req.json();

    // Validate that at least one field is provided for update
    if (!requestData.name && requestData.order_index === undefined) {
      return new Response(
        JSON.stringify({
          error: "At least one field (name or order_index) must be provided for update"
        }),
        { 
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    // Check if category exists
    const { data: existingCategory, error: fetchError } = await supabase
      .from('categories')
      .select('*')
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

    // If name is being updated, check for duplicates (excluding current category)
    if (requestData.name && requestData.name.trim() !== '') {
      const { data: duplicateCategory, error: checkError } = await supabase
        .from('categories')
        .select('id, name')
        .eq('name', requestData.name.trim())
        .neq('id', id)
        .single();

      if (checkError && checkError.code !== 'PGRST116') { // PGRST116 = no rows returned
        console.error('Error checking duplicate category name:', checkError);
        return new Response(
          JSON.stringify({
            message: "DUPLICATE_CATEGORY_CHECKING_IS_FAILED",
            error: checkError
          }),
          { 
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          }
        );
      }

      if (duplicateCategory) {
        return new Response(
          JSON.stringify({
            message: "CATEGORY_IS_EXISTED",
            category: duplicateCategory
          }),
          { 
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          }
        );
      }
    }

    // Prepare update data
    const updateData: any = {};
    if (requestData.name && requestData.name.trim() !== '') {
      updateData.name = requestData.name.trim();
    }
    if (requestData.order_index !== undefined) {
      updateData.order_index = requestData.order_index;
    }

    updateData.updated_at = requestData.updated_at;

    // Update the category
    const { data: updatedCategory, error: updateError } = await supabase
      .from('categories')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      console.error('Error updating category:', updateError);
      return new Response(
        JSON.stringify({
          message: "CATEGORY_UPDATE_IS_FAILED",
          error: updateError
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    return new Response(
      JSON.stringify({
        message: "CATEGORY_IS_UPDATED_SUCCESSFULLY",
        category: {
          remote_id: updatedCategory.id,
          name: updatedCategory.name,
          order_index: updatedCategory.order_index
        },
        previous_data: existingCategory,
        changes_made: updateData
      }),
      { 
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );

  } catch (error) {
    console.error('Error updating category:', error);
    return new Response(
      JSON.stringify({
        message: "CATEGORY_UPDATE_IS_FAILED",
        error: error
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  }
}