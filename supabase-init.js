/* ============================================================
   PEPP — zentraler Supabase-Client
   ------------------------------------------------------------
   Muss NACH @supabase/supabase-js und VOR dem seiten-eigenen
   <script> geladen werden. Stellt window.dbClient für alle
   Seiten bereit (löst die ehemals pro Seite duplizierte
   Konfiguration ab).
   ============================================================ */
(function () {
    const SUPABASE_URL = 'https://gfgiwajhdmdbygkoihwy.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdmZ2l3YWpoZG1kYnlna29paHd5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwODQ3NjcsImV4cCI6MjA5ODY2MDc2N30.jOs1S4gHjiFvUjVsfoSzzCToFAclHcZvwNw0qu43BB8';
    window.dbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
})();
