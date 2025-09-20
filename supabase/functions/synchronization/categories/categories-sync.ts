import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../index.ts'

interface CategoriesSyncRequest {
    categories: ClientCategory[];
}

interface ClientCategory {
    id: string;
    remote_id: string;
    name: string;
    order_index: number;
    is_deleted: number;
    updated_at: string;
    created_at: string;
}

interface RemoteCategory {
    id: number;
    name: string;
    order_index: number;
    is_deleted: number;
    updated_at: string;
    created_at: string;
}

interface RemoteCategoryIdIsNotFoundResponse {
    state: 'CATEGORY_ID_IS_NOT_PROVIDED';
    message?: string;
    id: string;
    remote_id?: string;
}

interface RemoteCategoryIdIsNotValidResponse {
    state: 'CATEGORY_ID_IS_NOT_VALID';
    id: string;
    remote_id: string;
}

interface ErrorIsOccuredResponse {
    state: 'AN_ERROR_OCCURED_IN_THIS_CATEGORY';
    errorMessage: string;
    id: string;
    remote_id: string;
}

interface CategoryIsNotFoundInRemote {
    state: 'CATEGORY_IS_NOT_FOUND_IN_THE_REMOTE';
    id: string;
    remote_id: string;
    name: string;
    order_index: number;
}

interface CategoriesHaveSameTimesResponse {
    state: 'CATEGORY_IN_THE_REMOTE_IS_THE_SAME';
    id: string;
    remote_id: string;
}

interface RemoteCategoryIsNewerResponse {
    state: 'CATEGORY_IN_THE_REMOTE_IS_NEWER';
    message?: string;
    id: number;
    remote_id?: number;
    name: string;
    order_index: number;
    is_deleted: number;
    updated_at: string;
    created_at: string;
}

interface RemoteCategoryIsDeprecatedResponse {
    state: 'CATEGORY_IN_THE_REMOTE_IS_DEPRECATED';
    id: string;
    remote_id: string;
    message?: string
}

type CategoryResponse =
    | RemoteCategoryIdIsNotFoundResponse
    | RemoteCategoryIdIsNotValidResponse
    | ErrorIsOccuredResponse
    | CategoryIsNotFoundInRemote
    | CategoriesHaveSameTimesResponse
    | RemoteCategoryIsNewerResponse
    | RemoteCategoryIsDeprecatedResponse;

interface CategoriesResponseSucceed {
    state: 'CATEGORIES_HAVE_SYNCED';
    categories: CategoryResponse[];
}

interface CategoriesResponseFailed {
    state: 'CATEGORIES_SYNC_IS_FAILED';
    errorMessage: string;
}

export async function handleSyncCategories(req: Request, supabase: SupabaseClient): Promise<Response> {
  try {
    const requestData: CategoriesSyncRequest = await req.json();
    const categoriesResponse: CategoryResponse[] = [];

    for (let i = 0; i < requestData.categories.length; i++) {
        const clientCategory: ClientCategory = requestData.categories[i];

        // In case either the category's id is null or any falsy value
        if (!clientCategory.remote_id) {
            const categoryResponse: RemoteCategoryIdIsNotFoundResponse = {
                state: 'CATEGORY_ID_IS_NOT_PROVIDED',
                id: clientCategory.id
            }

            const categoryData = { ...clientCategory } as any
            delete categoryData.id
            delete categoryData.remote_id

            // Then create a new category
            const { data: newCategory, error: createError } = await _handleCreateCategory(supabase, categoryData)

            if (createError) {
                categoryResponse.message = 'An error occured when createing this category.'
            } else {
                categoryResponse.message = 'The category in the remote has created.'
                categoryResponse.remote_id = newCategory.id
            }

            categoriesResponse.push(categoryResponse)
            continue
        }

        // In case if the category's id is not a numeric value
        if (!(typeof clientCategory.remote_id === 'number' || isNumericString(clientCategory.remote_id))) {
            const categoryResponse: RemoteCategoryIdIsNotValidResponse = {
                state: 'CATEGORY_ID_IS_NOT_VALID',
                id: clientCategory.id,
                remote_id: clientCategory.remote_id
            }
            categoriesResponse.push(categoryResponse)
        }

        const { data: remoteCategory, error: fetchError }: { data: RemoteCategory, error: any } = await _handleFetchCategory(supabase, parseInt(clientCategory.remote_id))

        // In case if an error occured while handling this category
        if (fetchError) {
            const categoryResponse: ErrorIsOccuredResponse = {
                state: 'AN_ERROR_OCCURED_IN_THIS_CATEGORY',
                errorMessage: fetchError.message,
                id: clientCategory.id,
                remote_id: clientCategory.remote_id
            }
            categoriesResponse.push(categoryResponse)
        }

        // In case if the category is not found in the remote
        if (!remoteCategory) {
            const categoryResponse: CategoryIsNotFoundInRemote = {
                state: 'CATEGORY_IS_NOT_FOUND_IN_THE_REMOTE',
                id: clientCategory.id,
                remote_id: clientCategory.remote_id,
                name: clientCategory.name,
                order_index: clientCategory.order_index
            }
            categoriesResponse.push(categoryResponse)
            continue
        }

        // Convert both timestamps to UTC for fair comparison
        const remoteUpdatedAt = toUTCDate(remoteCategory.updated_at); // The updated_at in the remote database is guaranteed
        const clientUpdatedAt = clientCategory.updated_at
            ? toUTCDate(clientCategory.updated_at)
            : toUTCDate(clientCategory.created_at!);

        // Add small tolerance (e.g., 1 second) to handle minor timing differences
        const timeDifferenceMs = Math.abs(remoteUpdatedAt.getTime() - clientUpdatedAt.getTime());
        const toleranceMs = 1000; // 1 second tolerance

        if (timeDifferenceMs <= toleranceMs) { // Timestamps are essentially the same
            const categoryResponse: CategoriesHaveSameTimesResponse = {
                state: 'CATEGORY_IN_THE_REMOTE_IS_THE_SAME',
                id: clientCategory.id,
                remote_id: clientCategory.remote_id
            }
            categoriesResponse.push(categoryResponse)
        } else if (remoteUpdatedAt > clientUpdatedAt) { // Remote version is newer: Give the newer category
            const categoryResponse: RemoteCategoryIsNewerResponse = { state: 'CATEGORY_IN_THE_REMOTE_IS_NEWER', ...remoteCategory }
            categoryResponse.id = parseInt(clientCategory.id)
            categoryResponse.remote_id = remoteCategory.id
            categoriesResponse.push(categoryResponse)
        } else { // Remote version is deprecated: Update it with the client's category
            const categoryResponse: RemoteCategoryIsDeprecatedResponse = {
                state: 'CATEGORY_IN_THE_REMOTE_IS_DEPRECATED',
                id: clientCategory.id,
                remote_id: clientCategory.remote_id
            }

            // Update the category
            const { error: updateError } = await _handleUpdateCategory(supabase, remoteCategory.id, {
                name: clientCategory.name,
                order_index: clientCategory.order_index,
                is_deleted: clientCategory.is_deleted
            })

            if (updateError) {
                categoryResponse.message = 'An error occured when updating the category.'
            } else {
                categoryResponse.message = 'The category in the remote has updated.'
            }

            categoriesResponse.push(categoryResponse)
        }
    }

    const response: CategoriesResponseSucceed = { state: 'CATEGORIES_HAVE_SYNCED', categories: categoriesResponse };
    return new Response(JSON.stringify(response), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error: any) {
    console.error('Error in handleSyncFetch:', error);
    const response: CategoriesResponseFailed = { state: 'CATEGORIES_SYNC_IS_FAILED', errorMessage: error.message }
    return new Response(JSON.stringify(response), { 
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
}

async function _handleCreateCategory(
    supabase: SupabaseClient,
    categoryData: {
        name: string;
        order_index: number;
        is_deleted: number;
        updated_at: string;
        created_at: string;
    }
) {
    try {
        const nowUTC = new Date().toISOString();
        return await supabase
            .from('categories')
            .insert({
                ...categoryData,
                created_at: nowUTC,
                updated_at: nowUTC
            })
            .select()
            .single();
    } catch (error) {
        console.error('Error creating category:', error);
        throw error;
    }
}

async function _handleFetchCategory(supabase: SupabaseClient, id: number) {
    try {
        return await supabase
            .from('categories')
            .select('*')
            .eq('id', id)
            .single();
    } catch (error) {
        console.error('Error fetching category:', error);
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
    }
) {
    try {
        const nowUTC = new Date().toISOString();
        
        return await supabase
            .from('categories')
            .update({
                ...updateData,
                updated_at: nowUTC
            })
            .eq('id', id)
            .select()
            .single();
    } catch (error) {
        console.error('Error updating category:', error);
        throw error;
    }
}

// Helper function to ensure UTC comparison
function toUTCDate(dateString: string): Date {
  const date = new Date(dateString);
  // If the date string doesn't include timezone info, treat as UTC
  if (!dateString.includes('Z') && !dateString.includes('+') && !dateString.includes('-', 10)) {
    return new Date(dateString + 'Z');
  }
  return date;
}

// Helper function to check if a string only contains numeric values (0-9)
function isNumericString(value: String) {
  if (typeof value !== 'string') {
    return false;
  }
  return /^\d+$/.test(value);
}