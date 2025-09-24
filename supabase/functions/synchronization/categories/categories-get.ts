import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

interface CategoryResponse {
  remote_id: number;
  name: string;
  order_index: number;
}

interface SucceedResponse {
  message: "CATEGORIES_IS_FETCHED_SUCCESSFULLY";
  categories: CategoryResponse[];
  count: number;
}

interface FailedResponse {
  message: "CATEGORIES_FETCHING_IS_FAILED";
  error: any;
}

export async function handleGetCategories(
  req: Request,
  supabase: SupabaseClient,
): Promise<Response> {
  try {
    const url = new URL(req.url);
    const exceptsString: string | null = url.searchParams.get("excepts");

    // Fetch all categories from database, ordered by 'order_index' field
    const filterBuilder = supabase
      .from("categories")
      .select("*")
      .eq("is_deleted", 0)
      .order("order_index", { ascending: true });

    if (exceptsString) {
      filterBuilder.not("id", "in", `(${exceptsString})`);
    }

    let { data: categories, error } = await filterBuilder;

    if (error) {
      console.error("Error fetching categories:", error);
      return new Response(
        JSON.stringify({
          message: "CATEGORIES_FETCHING_IS_FAILED",
          error: error,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    categories = categories!.map((category) => ({
      remote_id: category.id,
      name: category.name,
      order_index: category.order_index,
    }));

    const successResponse: SucceedResponse = {
      message: "CATEGORIES_IS_FETCHED_SUCCESSFULLY",
      categories: categories || [],
      count: categories?.length || 0,
    };

    return new Response(JSON.stringify(successResponse), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching categories:", error);

    const failedResponse: FailedResponse = {
      message: "CATEGORIES_FETCHING_IS_FAILED",
      error: error,
    };

    return new Response(JSON.stringify(failedResponse), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}
