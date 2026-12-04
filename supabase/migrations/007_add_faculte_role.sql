-- =====================================================================
-- Migration 007 : Ajout du rôle 'faculte' (Doyen de la faculté)
-- Isolé dans sa propre migration avant son utilisation dans les fonctions.
-- =====================================================================

alter type public.app_role add value if not exists 'faculte';
