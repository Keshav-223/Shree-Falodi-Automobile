-- Run against Lovable Cloud; all test records and claims are rolled back.
BEGIN;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","email":"inventory-test@example.invalid","user_metadata":{"username":"stock-manager"}}', true);
DO $$
DECLARE item_id uuid; actual_name text; actual_user uuid;
BEGIN
  INSERT INTO public.inventory(kind, name, owner_id, quantity)
  VALUES ('bike', 'Activity attribution verification', auth.uid(), 1) RETURNING id INTO item_id;
  SELECT modified_by_name, modified_by INTO actual_name, actual_user FROM public.stock_movements WHERE inventory_id = item_id AND action = 'Added';
  IF actual_name IS DISTINCT FROM 'stock-manager' OR actual_user IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Added activity must record the authenticated modifier';
  END IF;
  PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","email":"inventory-test@example.invalid","user_metadata":{"username":"updated-manager"}}', true);
  UPDATE public.inventory SET quantity = 3 WHERE id = item_id;
  SELECT modified_by_name INTO actual_name FROM public.stock_movements WHERE inventory_id = item_id AND action = 'Stock in';
  IF actual_name IS DISTINCT FROM 'updated-manager' THEN RAISE EXCEPTION 'Stock activity must record its own modifier'; END IF;
  SELECT modified_by_name INTO actual_name FROM public.stock_movements WHERE inventory_id = item_id AND action = 'Added';
  IF actual_name IS DISTINCT FROM 'stock-manager' THEN RAISE EXCEPTION 'Earlier attribution must not change on subsequent edits'; END IF;
  UPDATE public.inventory SET name = 'Activity attribution edited' WHERE id = item_id;
  SELECT modified_by_name INTO actual_name FROM public.stock_movements WHERE inventory_id = item_id AND action = 'Updated';
  IF actual_name IS DISTINCT FROM 'updated-manager' THEN RAISE EXCEPTION 'Non-stock edits must capture modifier'; END IF;
  DELETE FROM public.inventory WHERE id = item_id;
  SELECT modified_by_name INTO actual_name FROM public.stock_movements WHERE inventory_id = item_id AND action = 'Deleted';
  IF actual_name IS DISTINCT FROM 'updated-manager' THEN RAISE EXCEPTION 'Deletion activity must capture modifier'; END IF;
  INSERT INTO public.stock_movements(owner_id,item_name,kind,action,change,quantity_after,modified_by_name)
  VALUES(auth.uid(),'Spoof verification','bike','Updated',0,0,'spoofed-name') RETURNING modified_by_name INTO actual_name;
  IF actual_name IS DISTINCT FROM 'updated-manager' THEN RAISE EXCEPTION 'Caller-supplied attribution must be ignored'; END IF;
END $$;
ROLLBACK;