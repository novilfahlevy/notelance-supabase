import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4"

import { handleSyncCategories } from "./categories/categories-sync.ts"
import { handleGetCategories } from './categories/categories-get.ts'
import { handleAddCategory } from './categories/categories-add.ts'
import { handleUpdateCategory } from './categories/categories-update.ts'
import { handleDeleteCategory } from './categories/categories-delete.ts'

import { handleSyncNotes } from "./notes/notes-sync.ts"
import { handleFetchNotes } from "./notes/notes-get.ts"
import { handleSaveNote } from "./notes/notes-save.ts"
import { handleNoteDelete } from './notes/notes-delete.ts'

console.log("Note Sync Function Started!")

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

Deno.serve(async (req) => {
  try {
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const url = new URL(req.url);
    const method = req.method;

    // Handle preflight requests
    if (method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    // Route: /notes-sync (POST)
    if (url.pathname.endsWith('/notes/sync') && method === 'POST') {
      return await handleSyncNotes(req, supabase);
    }

    // Route: /notes (GET)
    if (url.pathname.endsWith('/notes') && method === 'GET') {
      return await handleFetchNotes(req, supabase);
    }

    // Route: /notes (POST)
    if (url.pathname.endsWith('/notes') && method === 'POST') {
      return await handleSaveNote(req, supabase);
    }

    // Route: /notes/{id} (DELETE) - Delete note
    if (url.pathname.includes('/notes') && method === 'DELETE') {
      return await handleNoteDelete(req, supabase);
    }

    // Route: /categories/sync (POST)
    if (url.pathname.endsWith('/categories/sync') && method === 'POST') {
      return await handleSyncCategories(req, supabase);
    }

    // Route: /categories (GET)
    if (url.pathname.endsWith('/categories') && method === 'GET') {
      return await handleGetCategories(req, supabase);
    }

    // Route: /categories (POST)
    if (url.pathname.endsWith('/categories') && method === 'POST') {
      return await handleAddCategory(req, supabase);
    }

    // Route: /categories/{id} (PUT) - Update category
    if (url.pathname.includes('/categories/') && method === 'PUT') {
      return await handleUpdateCategory(req, supabase);
    }

    // Route: /categories/{id} (DELETE) - Delete category
    if (url.pathname.includes('/categories/') && method === 'DELETE') {
      return await handleDeleteCategory(req, supabase);
    }

    // Route not found
    return new Response(
      JSON.stringify({
        error: 'Route not found. Available routes: /notes-sync (POST), /notes (GET, POST), /notes/{id} (DELETE), /categories-sync (POST), /categories (GET, POST), /categories/{id} (PUT, DELETE).'
      }),
      { 
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      }
    );

  } catch (error) {
    console.error('Function error:', error);
    return new Response(
      JSON.stringify({
        error: "Internal server error",
        details: error.message
      }),
      { 
        status: 500,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Content-Type': 'application/json'
        }
      }
    );
  }
});