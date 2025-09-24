import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

interface UpdateCategoryRequest {
  name?: string;
  order_index?: number;
  updated_at: string;
}

interface CategoryData {
  remote_id: number;
  name: string;
  order_index: number;
}

interface ErrorResponse {
  error: string;
}

interface CategoryCheckingFailedResponse {
  message: "CATEGORY_CHECKING_IS_FAILED";
  error: any;
}

interface CategoryNotFoundResponse {
  message: "CATEGORY_NOT_FOUND";
  category_id: number;
}

interface DuplicateCheckingFailedResponse {
  message: "DUPLICATE_CATEGORY_CHECKING_IS_FAILED";
  error: any;
}

interface CategoryExistsResponse {
  message: "CATEGORY_IS_EXISTED";
  category: {
    id: number;
    name: string;
  };
}

interface CategoryUpdateFailedResponse {
  message: "CATEGORY_UPDATE_IS_FAILED";
  error: any;
}

interface CategoryUpdateSuccessResponse {
  message: "CATEGORY_IS_UPDATED_SUCCESSFULLY";
  category: CategoryData;
}

export async function handleUpdateCategory(
  req: Request,
  supabase: SupabaseClient,
): Promise<Response> {
  try {
    const url = new URL(req.url);
    const pathParts = url.pathname.split("/");
    const categoryId = pathParts[pathParts.length - 1];

    // Validate category ID
    if (!categoryId || isNaN(parseInt(categoryId))) {
      const errorResponse: ErrorResponse = {
        error: "Invalid category ID provided",
      };

      return new Response(
        JSON.stringify(errorResponse),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const id = parseInt(categoryId);
    const requestData: UpdateCategoryRequest = await req.json();

    // Validate that at least one field is provided for update
    if (!requestData.name && requestData.order_index === undefined) {
      const errorResponse: ErrorResponse = {
        error:
          "At least one field (name or order_index) must be provided for update",
      };

      return new Response(
        JSON.stringify(errorResponse),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Check if category exists
    const { data: existingCategory, error: fetchError } = await supabase
      .from("categories")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchError && fetchError.code !== "PGRST116") { // PGRST116 = no rows returned
      console.error("Error checking existing category:", fetchError);

      const failedResponse: CategoryCheckingFailedResponse = {
        message: "CATEGORY_CHECKING_IS_FAILED",
        error: fetchError,
      };

      return new Response(
        JSON.stringify(failedResponse),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (!existingCategory) {
      const notFoundResponse: CategoryNotFoundResponse = {
        message: "CATEGORY_NOT_FOUND",
        category_id: id,
      };

      return new Response(
        JSON.stringify(notFoundResponse),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // If name is being updated, check for duplicates (excluding current category)
    if (requestData.name && requestData.name.trim() !== "") {
      const { data: duplicateCategory, error: checkError } = await supabase
        .from("categories")
        .select("id, name")
        .eq("name", requestData.name.trim())
        .neq("id", id)
        .single();

      if (checkError && checkError.code !== "PGRST116") { // PGRST116 = no rows returned
        console.error("Error checking duplicate category name:", checkError);

        const duplicateCheckFailedResponse: DuplicateCheckingFailedResponse = {
          message: "DUPLICATE_CATEGORY_CHECKING_IS_FAILED",
          error: checkError,
        };

        return new Response(
          JSON.stringify(duplicateCheckFailedResponse),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      if (duplicateCategory) {
        const categoryExistsResponse: CategoryExistsResponse = {
          message: "CATEGORY_IS_EXISTED",
          category: duplicateCategory,
        };

        return new Response(
          JSON.stringify(categoryExistsResponse),
          {
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
    }

    // Prepare update data
    const updateData: any = {};
    if (requestData.name && requestData.name.trim() !== "") {
      updateData.name = requestData.name.trim();
    }
    if (requestData.order_index !== undefined) {
      updateData.order_index = requestData.order_index;
    }

    updateData.updated_at = requestData.updated_at;

    // Update the category
    const { data: updatedCategory, error: updateError } = await supabase
      .from("categories")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating category:", updateError);

      const updateFailedResponse: CategoryUpdateFailedResponse = {
        message: "CATEGORY_UPDATE_IS_FAILED",
        error: updateError,
      };

      return new Response(JSON.stringify(updateFailedResponse), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const successResponse: CategoryUpdateSuccessResponse = {
      message: "CATEGORY_IS_UPDATED_SUCCESSFULLY",
      category: {
        remote_id: updatedCategory.id,
        name: updatedCategory.name,
        order_index: updatedCategory.order_index,
      },
    };

    return new Response(JSON.stringify(successResponse), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error updating category:", error);

    const updateFailedResponse: CategoryUpdateFailedResponse = {
      message: "CATEGORY_UPDATE_IS_FAILED",
      error: error,
    };

    return new Response(
      JSON.stringify(updateFailedResponse),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
}
