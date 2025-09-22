import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../index.ts'

export async function handleGetCategories(req: Request, supabase: SupabaseClient): Promise<Response> {
  try {
    // Fetch all categories from database, ordered by 'order_index' field
    let { data: categories, error } = await supabase
      .from('categories')
      .select('*')
      .neq('is_deleted', 1)
      .order('order_index', { ascending: true });

    if (error) {
      console.error('Error fetching categories:', error);
      return new Response(
        JSON.stringify({
          message: "CATEGORIES_FETCHING_IS_FAILED",
          error: error
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        }
      );
    }

    categories = categories.map(category => ({
      remote_id: category.id,
      name: category.name,
      order_index: category.order_index
    }));

    return new Response(
      JSON.stringify({
        message: "CATEGORIES_IS_FETCHED_SUCCESSFULLY",
        categories: categories || [],
        count: categories?.length || 0
      }),
      { 
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );

  } catch (error) {
    console.error('Error fetching categories:', error);
    return new Response(
      JSON.stringify({
        message: "CATEGORIES_FETCHING_IS_FAILED",
        error: error
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );
  }
}