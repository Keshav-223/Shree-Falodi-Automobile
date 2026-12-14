-- Run against Lovable Cloud; all test records and claims are rolled back.
BEGIN;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","email":"inventory-test@example.invalid","user_metadata":{"username":"stock-manager"}}', true);
DO $$
DECLARE item_id uuid; actual_name text; actual_user uuid;
BEGIN
  INSERT INTO public.inventory(kind, name, owner_id, updated_by_name)
  VALUES ('bike', 'Updater verification', auth.uid(), 'spoofed-name')
  RETURNING id, updated_by_name, updated_by INTO item_id, actual_name, actual_user;
  IF actual_name IS DISTINCT FROM 'stock-manager' OR actual_user IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'New inventory must record the authenticated username';
  END IF;
  PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","email":"inventory-test@example.invalid","user_metadata":{"username":"updated-manager"}}', true);
  UPDATE public.inventory SET quantity = 2, updated_by_name = 'spoofed-name' WHERE id = item_id;
  SELECT updated_by_name INTO actual_name FROM public.inventory WHERE id = item_id;
  IF actual_name IS DISTINCT FROM 'updated-manager' THEN
    RAISE EXCEPTION 'Stock edits must record the latest authenticated username, not caller attribution';
  END IF;
END $$;
ROLLBACK;