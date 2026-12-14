CREATE TABLE public.inventory (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid DEFAULT auth.uid(), kind text NOT NULL CHECK (kind IN ('part','bike')), name text NOT NULL, sku text, category text NOT NULL DEFAULT '', model text NOT NULL DEFAULT '', variant text NOT NULL DEFAULT '', colour text NOT NULL DEFAULT '', engine_cc integer NOT NULL DEFAULT 0, vin text, engine_number text, quantity integer NOT NULL DEFAULT 0 CHECK(quantity >= 0), purchase_price numeric NOT NULL DEFAULT 0 CHECK(purchase_price >= 0), selling_price numeric NOT NULL DEFAULT 0 CHECK(selling_price >= 0), supplier text NOT NULL DEFAULT '', arrival_date date NOT NULL DEFAULT CURRENT_DATE, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.inventory TO anon; GRANT SELECT,INSERT,UPDATE,DELETE ON public.inventory TO authenticated; GRANT ALL ON public.inventory TO service_role;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY demo_read ON public.inventory FOR SELECT TO anon USING(owner_id IS NULL);
CREATE POLICY own_read ON public.inventory FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE POLICY own_insert ON public.inventory FOR INSERT TO authenticated WITH CHECK(owner_id=auth.uid());
CREATE POLICY own_update ON public.inventory FOR UPDATE TO authenticated USING(owner_id=auth.uid()) WITH CHECK(owner_id=auth.uid());
CREATE POLICY own_delete ON public.inventory FOR DELETE TO authenticated USING(owner_id=auth.uid());
CREATE UNIQUE INDEX inventory_sku_unique ON public.inventory(owner_id,lower(sku)) WHERE sku IS NOT NULL;
CREATE UNIQUE INDEX inventory_vin_unique ON public.inventory(owner_id,lower(vin)) WHERE vin IS NOT NULL;
CREATE UNIQUE INDEX inventory_engine_unique ON public.inventory(owner_id,lower(engine_number)) WHERE engine_number IS NOT NULL;
CREATE TABLE public.stock_movements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid, inventory_id uuid, item_name text NOT NULL, kind text NOT NULL, action text NOT NULL, change integer NOT NULL, quantity_after integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.stock_movements TO anon,authenticated; GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY demo_movements ON public.stock_movements FOR SELECT TO anon USING(owner_id IS NULL);
CREATE POLICY own_movements ON public.stock_movements FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE FUNCTION public.track_inventory() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN IF TG_OP='DELETE' THEN INSERT INTO public.stock_movements(owner_id,inventory_id,item_name,kind,action,change,quantity_after) VALUES(OLD.owner_id,OLD.id,OLD.name,OLD.kind,'Deleted',-OLD.quantity,0); RETURN OLD; END IF; IF TG_OP='INSERT' THEN INSERT INTO public.stock_movements(owner_id,inventory_id,item_name,kind,action,change,quantity_after) VALUES(NEW.owner_id,NEW.id,NEW.name,NEW.kind,'Added',NEW.quantity,NEW.quantity); ELSE NEW.updated_at=now(); INSERT INTO public.stock_movements(owner_id,inventory_id,item_name,kind,action,change,quantity_after) VALUES(NEW.owner_id,NEW.id,NEW.name,NEW.kind,CASE WHEN NEW.quantity>OLD.quantity THEN 'Stock in' WHEN NEW.quantity<OLD.quantity THEN 'Stock out' ELSE 'Updated' END,NEW.quantity-OLD.quantity,NEW.quantity); END IF; RETURN NEW; END $$;
CREATE TRIGGER inventory_tracking BEFORE INSERT OR UPDATE OR DELETE ON public.inventory FOR EACH ROW EXECUTE FUNCTION public.track_inventory();
INSERT INTO public.inventory(owner_id,kind,name,sku,category,model,quantity,purchase_price,selling_price,supplier,arrival_date) VALUES
(NULL,'part','Front Brake Pad','45105-KST-940','Braking','Splendor Plus',4,180,280,'Hero Genuine Parts','2026-12-08'),
(NULL,'part','Engine Oil 10W-30','08232-2MA-001','Lubricants','All Hero Models',85,260,380,'Hero Genuine Parts','2026-12-09'),
(NULL,'part','Air Filter Assembly','17211-KST-940','Filters','HF Deluxe',3,110,190,'Hero Genuine Parts','2026-12-07'),
(NULL,'part','Chain Sprocket Kit','06401-KST-940','Transmission','Splendor Plus',0,720,1050,'Hero Genuine Parts','2026-12-06'),
(NULL,'part','Spark Plug','98056-57718','Electrical','Passion Pro',6,70,120,'NGK India','2026-12-08'),
(NULL,'part','Clutch Cable','22870-KST-940','Controls','Glamour',2,90,150,'Hero Genuine Parts','2026-12-05'),
(NULL,'part','Rear View Mirror','88210-KST-940','Body & Accessories','Splendor Plus',42,140,220,'Hero Genuine Parts','2026-12-09'),
(NULL,'part','Headlight Assembly','33100-KST-940','Electrical','HF Deluxe',18,620,890,'Hero Genuine Parts','2026-12-08'),
(NULL,'part','Oil Filter','15400-KST-940','Filters','Xtreme 160R',34,80,150,'Hero Genuine Parts','2026-12-04'),
(NULL,'part','Rear Brake Shoe','06430-KST-940','Braking','Splendor Plus',26,190,310,'Hero Genuine Parts','2026-12-07');
INSERT INTO public.inventory(owner_id,kind,name,model,variant,colour,engine_cc,vin,engine_number,quantity,purchase_price,selling_price,arrival_date) VALUES
(NULL,'bike','Splendor Plus','Splendor Plus','XTEC','Black',97,'MBLHA10A126000001','HA10E126000001',18,68000,82000,'2026-12-09'),
(NULL,'bike','HF Deluxe','HF Deluxe','Self Start','Red',97,'MBLHA11A126000002','HA11E126000002',12,52000,65000,'2026-12-08'),
(NULL,'bike','Xtreme 160R 4V','Xtreme 160R 4V','Dual Channel ABS','Stealth Black',163,'MBLKC01A126000003','KC01E126000003',8,118000,139500,'2026-12-09'),
(NULL,'bike','Glamour','Glamour','Disc','Candy Red',125,'MBLJA06A126000004','JA06E126000004',6,78000,92000,'2026-12-06'),
(NULL,'bike','Xpulse 200 4V','Xpulse 200 4V','Pro','White',199,'MBLMC01A126000005','MC01E126000005',5,142000,164000,'2026-12-07');