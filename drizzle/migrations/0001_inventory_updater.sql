ALTER TABLE public.inventory ADD COLUMN updated_by uuid, ADD COLUMN updated_by_name text;
CREATE OR REPLACE FUNCTION public.record_inventory_updater() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.updated_by := auth.uid();
    NEW.updated_by_name := COALESCE(NULLIF(btrim(auth.jwt()->'user_metadata'->>'username'), ''), NULLIF(btrim(auth.jwt()->'user_metadata'->>'full_name'), ''), NULLIF(btrim(auth.jwt()->'user_metadata'->>'name'), ''), NULLIF(split_part(auth.jwt()->>'email', '@', 1), ''), 'Unnamed user');
  ELSIF TG_OP = 'INSERT' THEN
    NEW.updated_by := NULL;
    NEW.updated_by_name := NULL;
  ELSE
    NEW.updated_by := OLD.updated_by;
    NEW.updated_by_name := OLD.updated_by_name;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_updater BEFORE INSERT OR UPDATE ON public.inventory FOR EACH ROW EXECUTE FUNCTION public.record_inventory_updater();