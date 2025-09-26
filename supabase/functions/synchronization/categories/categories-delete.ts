import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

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

interface NotesCheckingFailedResponse {
  message: "NOTES_CHECKING_IS_FAILED";
  error: any;
}

interface CategoryDeletionFailedResponse {
  message: "CATEGORY_DELETION_IS_FAILED";
  error: any;
}

interface CategoryDeletionSuccessResponse {
  message: "CATEGORY_IS_DELETED_SUCCESSFULLY";
  category: {
    id: number;
    name: string;
  };
  notes_affected: boolean;
}

export async function handleDeleteCategory(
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

      return new Response(JSON.stringify(errorResponse), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const id = parseInt(categoryId);

    // Check if category exists and get its info
    const { data: existingCategory, error: fetchError } = await supabase
      .from("categories")
      .select("id, name")
      .eq("id", id)
      .single();

    if (fetchError && fetchError.code !== "PGRST116") { // PGRST116 = no rows returned
      console.error("Error checking existing category:", fetchError);

      const checkingFailedResponse: CategoryCheckingFailedResponse = {
        message: "CATEGORY_CHECKING_IS_FAILED",
        error: fetchError,
      };

      return new Response(
        JSON.stringify(checkingFailedResponse),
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

      return new Response(JSON.stringify(notFoundResponse), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if there are notes using this category
    const { data: notesUsingCategory, error: notesError } = await supabase
      .from("notes")
      .select("id")
      .eq("category_id", id)
      .limit(1);

    if (notesError) {
      console.error("Error checking notes with category:", notesError);

      const notesCheckFailedResponse: NotesCheckingFailedResponse = {
        message: "NOTES_CHECKING_IS_FAILED",
        error: notesError,
      };

      return new Response(JSON.stringify(notesCheckFailedResponse), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const hasNotes = notesUsingCategory && notesUsingCategory.length > 0;

    const now = new Date().toUTCString();

    const { error: deleteError } = await supabase
      .from("categories")
      .update({ is_deleted: 1, updated_at: now })
      .eq("id", id);

    await supabase
      .from("notes")
      .update({ category_id: null, updated_at: now })
      .eq("category_id", id)
      .select()
      .single();

    if (deleteError) {
      console.error("Error deleting category:", deleteError);

      const deletionFailedResponse: CategoryDeletionFailedResponse = {
        message: "CATEGORY_DELETION_IS_FAILED",
        error: deleteError,
      };

      return new Response(
        JSON.stringify(deletionFailedResponse),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const successResponse: CategoryDeletionSuccessResponse = {
      message: "CATEGORY_IS_DELETED_SUCCESSFULLY",
      category: existingCategory,
      notes_affected: hasNotes,
    };

    return new Response(JSON.stringify(successResponse), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error deleting category:", error);

    const deletionFailedResponse: CategoryDeletionFailedResponse = {
      message: "CATEGORY_DELETION_IS_FAILED",
      error: error,
    };

    return new Response(
      JSON.stringify(deletionFailedResponse),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
}
