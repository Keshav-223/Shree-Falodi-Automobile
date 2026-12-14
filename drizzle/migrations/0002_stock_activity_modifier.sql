ALTER TABLE public.stock_movements ADD COLUMN modified_by uuid, ADD COLUMN modified_by_name text;
CREATE OR REPLACE FUNCTION public.record_stock_modifier() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.modified_by := auth.uid();
  NEW.modified_by_name := CASE WHEN auth.uid() IS NOT NULL THEN COALESCE(NULLIF(btrim(auth.jwt()->'user_metadata'->>'username'), ''), NULLIF(btrim(auth.jwt()->'user_metadata'->>'full_name'), ''), NULLIF(btrim(auth.jwt()->'user_metadata'->>'name'), ''), NULLIF(split_part(auth.jwt()->>'email', '@', 1), ''), 'Unnamed user') ELSE NULL END;
  RETURN NEW;
END;
$$;
CREATE TRIGGER stock_activity_modifier BEFORE INSERT ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.record_stock_modifier();
COMMENT ON COLUMN public.stock_movements.modified_by_name IS 'Authenticated actor name captured at activity creation; historical missing names remain null.';