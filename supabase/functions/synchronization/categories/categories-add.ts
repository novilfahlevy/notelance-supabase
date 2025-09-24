import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4"
import { corsHeaders } from '../index.ts'

interface AddCategoryRequest {
  id: number;
  name: string;
  order_index: number;
  created_at: string;
  updated_at: string;
}

export async function handleAddCategory(req: Request, supabase: SupabaseClient): Promise<Response> {
  try {
    const requestData: AddCategoryRequest = await req.json();
    
    // Validate required fields
    if ((!requestData.name || requestData.name.trim() === '') || !requestData.id) {
      return new Response(
        JSON.stringify({
          error: "The id and name of the category must be stated"
        }),
        { 
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    // Check if category with same name already exists
    const { data: existingCategory, error: checkError } = await supabase
      .from('categories')
      .select()
      .eq('name', requestData.name.trim())
      .single();

    if (checkError && checkError.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.error('Error checking existing category:', checkError);
      return new Response(
        JSON.stringify({
          message: "CATEGORY_CHECKING_IS_FAILED",
          error: checkError
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    if (existingCategory) {
      return new Response(
        JSON.stringify({
          message: "CATEGORY_IS_EXISTED",
          remote_id: existingCategory.id,
          name: existingCategory.name,
          order_index: existingCategory.order_index,
          updated_at: existingCategory.updated_at
        }),
        { 
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    // If no order_index provided, set it to be the last (highest order_index + 1)
    let orderIndex = requestData.order_index || 0;
    if (!requestData.order_index) {
      const { data: lastCategory } = await supabase
        .from('categories')
        .select('order_index')
        .order('order_index', { ascending: false })
        .limit(1)
        .single();
      
      orderIndex = lastCategory ? lastCategory.order_index + 1 : 1;
    }

    // Insert new category
    const { data: newCategory, error } = await supabase
      .from('categories')
      .insert({
        id: requestData.id,
        name: requestData.name.trim(),
        order_index: orderIndex,
        created_at: requestData.created_at,
        updated_at: requestData.updated_at
      })
      .select()
      .single();

    if (error) {
      console.error('Error inserting category:', error);
      return new Response(
        JSON.stringify({
          message: "CATEGORY_CREATION_IS_FAILED",
          error: error
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    return new Response(
      JSON.stringify({
        message: "CATEGORY_IS_CREATED_SUCCESSFULLY",
        remote_id: newCategory.id,
        name: newCategory.name,
        order_index: newCategory.order_index,
        updated_at: newCategory.updated_at
      }),
      { 
        status: 201,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  } catch (error) {
    console.error('Error inserting category:', error);
    return new Response(
      JSON.stringify({
        message: "CATEGORY_CREATION_IS_FAILED",
        error: error
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  }
}