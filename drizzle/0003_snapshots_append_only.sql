-- insights_snapshots is append-only: a pulled row is evidence and never changes.
-- UPDATE is always refused. DELETE is refused for origin='real' rows; seed and synthetic rows may be
-- deleted because the seed reset (src/seed/world.ts wipe, src/seed/meta.ts seedMetaLens) regenerates them.
-- A deliberate reset of real rows sets `SELECT set_config('ovcar.snapshots_reset', 'on', true)` in its
-- transaction first. TRUNCATE fires no row trigger and stays allowed.
CREATE OR REPLACE FUNCTION insights_snapshots_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND (OLD.origin <> 'real' OR current_setting('ovcar.snapshots_reset', true) = 'on') THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'insights_snapshots is append-only: % refused (id %, origin %)', TG_OP, OLD.id, OLD.origin
    USING ERRCODE = 'restrict_violation';
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS insights_snapshots_append_only ON "insights_snapshots";--> statement-breakpoint
CREATE TRIGGER insights_snapshots_append_only BEFORE UPDATE OR DELETE ON "insights_snapshots"
  FOR EACH ROW EXECUTE FUNCTION insights_snapshots_append_only();
