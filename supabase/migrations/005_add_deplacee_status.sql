-- =====================================================================
-- Migration 005 : Ajout du statut 'deplacee' à l'enum booking_status
-- Doit être exécutée avant la migration 006 qui l'utilise dans les fonctions.
-- =====================================================================

alter type public.booking_status add value if not exists 'deplacee';
