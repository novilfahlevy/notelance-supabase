import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { corsHeaders } from "../index.ts";

interface CategoriesSyncRequest {
  categories: ClientCategory[];
}

interface ClientCategory {
  client_id: number;
  remote_id: number;
  name: string;
  order_index: number;
  is_deleted: number;
  updated_at: string;
  created_at: string;
}

interface RemoteCategoryIdIsNotFoundResponse {
  state: "CATEGORY_ID_IS_NOT_PROVIDED";
  message?: string;
  client_id: number;
  remote_id: number | null;
}

interface RemoteCategoryIdIsNotValidResponse {
  state: "CATEGORY_ID_IS_NOT_VALID";
  client_id: number;
  remote_id: number;
}

interface ErrorIsOccurredCategoryResponse {
  state: "AN_ERROR_OCCURRED_IN_THIS_CATEGORY";
  errorMessage: string;
  client_id: number;
  remote_id: number;
}

interface CategoryIsNotFoundInRemote {
  state: "CATEGORY_IS_NOT_FOUND_IN_THE_REMOTE";
  client_id: number;
  remote_id: number;
  name: string;
  order_index: number;
}

interface CategoriesHaveSameTimesResponse {
  state: "CATEGORY_IN_THE_REMOTE_IS_THE_SAME";
  client_id: number;
  remote_id: number;
}

interface RemoteCategoryIsNewerResponse {
  state: "CATEGORY_IN_THE_REMOTE_IS_NEWER";
  message?: string;
  client_id: number;
  remote_id: number;
  name: string;
  order_index: number;
  is_deleted: number;
  updated_at: string;
  created_at: string;
}

interface RemoteCategoryIsDeprecatedResponse {
  state: "CATEGORY_IN_THE_REMOTE_IS_DEPRECATED";
  client_id: number;
  remote_id: number;
  message?: string;
}

type CategoryResponse =
  | RemoteCategoryIdIsNotFoundResponse
  | RemoteCategoryIdIsNotValidResponse
  | ErrorIsOccurredCategoryResponse
  | CategoryIsNotFoundInRemote
  | CategoriesHaveSameTimesResponse
  | RemoteCategoryIsNewerResponse
  | RemoteCategoryIsDeprecatedResponse;

interface CategoriesResponseSucceed {
  state: "CATEGORIES_HAVE_SYNCED";
  categories: CategoryResponse[];
}

interface CategoriesResponseFailed {
  state: "CATEGORIES_SYNC_IS_FAILED";
  errorMessage: string;
}

export async function handleSyncCategories(
  req: Request,
  supabase: SupabaseClient,
): Promise<Response> {
  try {
    const requestData: CategoriesSyncRequest = await req.json();
    const categoriesResponse: CategoryResponse[] = [];

    for (let i = 0; i < requestData.categories.length; i++) {
      const clientCategory: ClientCategory = requestData.categories[i];

      // In case either the category's id is null or any falsy value
      if (!clientCategory.remote_id) {
        const categoryResponse: RemoteCategoryIdIsNotFoundResponse = {
          state: "CATEGORY_ID_IS_NOT_PROVIDED",
          client_id: clientCategory.client_id,
          remote_id: null,
        };

        // Then create a new category
        const { data: newCategory, error: createError } =
          await _handleCreateCategory(supabase, {
            name: clientCategory.name,
            order_index: clientCategory.order_index,
            is_deleted: clientCategory.is_deleted,
            created_at: new Date(clientCategory.created_at),
            updated_at: new Date(clientCategory.updated_at),
          });

        if (createError) {
          categoryResponse.message =
            "An error occured when createing this category.";
        } else {
          categoryResponse.message = "The category in the remote has created.";
          categoryResponse.remote_id = newCategory.id;
        }

        categoriesResponse.push(categoryResponse);
        continue;
      }

      // In case if the category's id is not a numeric value
      if (
        clientCategory.remote_id &&
        !(typeof clientCategory.remote_id === "number")
      ) {
        const categoryResponse: RemoteCategoryIdIsNotValidResponse = {
          state: "CATEGORY_ID_IS_NOT_VALID",
          client_id: clientCategory.client_id,
          remote_id: clientCategory.remote_id,
        };
        categoriesResponse.push(categoryResponse);
      }

      const { data: remoteCategory, error: fetchError } =
        await _handleFetchCategory(
          supabase,
          clientCategory.remote_id,
        );

      // In case if an error occured while handling this category
      if (fetchError) {
        const categoryResponse: ErrorIsOccurredCategoryResponse = {
          state: "AN_ERROR_OCCURRED_IN_THIS_CATEGORY",
          errorMessage: fetchError.message,
          client_id: clientCategory.client_id,
          remote_id: clientCategory.remote_id,
        };
        categoriesResponse.push(categoryResponse);
      }

      // In case if the category is not found in the remote
      if (!remoteCategory) {
        const categoryResponse: CategoryIsNotFoundInRemote = {
          state: "CATEGORY_IS_NOT_FOUND_IN_THE_REMOTE",
          client_id: clientCategory.client_id,
          remote_id: clientCategory.remote_id,
          name: clientCategory.name,
          order_index: clientCategory.order_index,
        };
        categoriesResponse.push(categoryResponse);
        continue;
      }

      // Convert both timestamps to UTC for fair comparison
      const clientUpdatedAt = new Date(clientCategory.updated_at); // The updated_at in the client database is guaranteed
      const remoteUpdatedAt = new Date(remoteCategory.updated_at); // The updated_at in the remote database is guaranteed

      // Add small tolerance (e.g., 1 second) to handle minor timing differences
      const timeDifferenceMs = Math.abs(
        remoteUpdatedAt.getTime() - clientUpdatedAt.getTime(),
      );
      const toleranceMs = 1000; // 1 second tolerance

      if (timeDifferenceMs <= toleranceMs) { // Timestamps are essentially the same
        const categoryResponse: CategoriesHaveSameTimesResponse = {
          state: "CATEGORY_IN_THE_REMOTE_IS_THE_SAME",
          client_id: clientCategory.client_id,
          remote_id: clientCategory.remote_id,
        };
        categoriesResponse.push(categoryResponse);
      } else if (remoteUpdatedAt > clientUpdatedAt) { // Remote version is newer: Give the newer category
        const categoryResponse: RemoteCategoryIsNewerResponse = {
          state: "CATEGORY_IN_THE_REMOTE_IS_NEWER",
          ...remoteCategory,
        };
        categoryResponse.client_id = clientCategory.client_id;
        categoryResponse.remote_id = remoteCategory.id;
        categoriesResponse.push(categoryResponse);
      } else { // Remote version is deprecated: Update it with the client's category
        const categoryResponse: RemoteCategoryIsDeprecatedResponse = {
          state: "CATEGORY_IN_THE_REMOTE_IS_DEPRECATED",
          client_id: clientCategory.client_id,
          remote_id: clientCategory.remote_id,
        };

        // Update the category
        const { error: updateError } = await _handleUpdateCategory(
          supabase,
          remoteCategory.id,
          {
            name: clientCategory.name,
            order_index: clientCategory.order_index,
            is_deleted: clientCategory.is_deleted,
            updated_at: clientUpdatedAt.toISOString(),
          },
        );

        if (clientCategory.is_deleted) {
          await supabase
            .from("notes")
            .update({ category_id: null, updated_at: clientUpdatedAt.toISOString() })
            .eq("category_id", clientCategory.remote_id)
            .select()
            .single();
        }

        if (updateError) {
          categoryResponse.message =
            "An error occured when updating the category.";
        } else {
          categoryResponse.message = "The category in the remote has updated.";
        }

        categoriesResponse.push(categoryResponse);
      }
    }

    const response: CategoriesResponseSucceed = {
      state: "CATEGORIES_HAVE_SYNCED",
      categories: categoriesResponse,
    };
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in handleSyncFetch:", error);
    const response: CategoriesResponseFailed = {
      state: "CATEGORIES_SYNC_IS_FAILED",
      errorMessage: error.message,
    };
    return new Response(JSON.stringify(response), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

async function _handleCreateCategory(
  supabase: SupabaseClient,
  categoryData: {
    name: string;
    order_index: number;
    is_deleted: number;
    created_at: Date;
    updated_at: Date;
  },
) {
  try {
    return await supabase
      .from("categories")
      .insert(categoryData)
      .select()
      .single();
  } catch (error) {
    console.error("Error creating category:", error);
    throw error;
  }
}

async function _handleFetchCategory(supabase: SupabaseClient, id: number) {
  try {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .eq("id", id)
      .single();

    if (error && error.code === "PGRST116") {
      // PGRST116 = no rows found
      return { data: null, error: null };
    }
    
    return { data, error };
  } catch (error) {
    console.error("Error fetching category:", error);
    throw error;
  }
}

async function _handleUpdateCategory(
  supabase: SupabaseClient,
  id: number,
  updateData: {
    name: string;
    order_index: number;
    is_deleted: number;
    updated_at: string;
  },
) {
  try {
    return await supabase
      .from("categories")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();
  } catch (error) {
    console.error("Error updating category:", error);
    throw error;
  }
}