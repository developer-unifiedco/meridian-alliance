<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
            CREATE FUNCTION zyluna_product_search_document(product products)
            RETURNS tsvector LANGUAGE sql VOLATILE AS $$
                SELECT to_tsvector('pg_catalog.simple', concat_ws(
                    ' ',
                    ($1).name,
                    ($1).description,
                    ($1).use_cases,
                    ($1).search_aliases,
                    (
                        SELECT concat_ws(' ', parent.name, category.name)
                        FROM categories AS category
                        LEFT JOIN categories AS parent ON parent.id = category.parent_id
                        WHERE category.id = ($1).category_id
                    ),
                    (
                        SELECT string_agg(DISTINCT btrim(variant.name), ' ' ORDER BY btrim(variant.name))
                        FROM product_variants AS variant
                        WHERE variant.product_id = ($1).id AND variant.is_active
                    )
                ))
            $$;

            CREATE FUNCTION zyluna_set_product_search_document()
            RETURNS trigger LANGUAGE plpgsql AS $$
            DECLARE
                category_parent_id bigint;
            BEGIN
                IF TG_OP = 'INSERT' OR NEW.category_id IS DISTINCT FROM OLD.category_id THEN
                    SELECT parent_id INTO category_parent_id
                    FROM categories WHERE id = NEW.category_id FOR SHARE;

                    PERFORM 1 FROM categories WHERE id = category_parent_id FOR SHARE;
                END IF;

                NEW.search_tsv := zyluna_product_search_document(NEW);

                RETURN NEW;
            END;
            $$;

            CREATE FUNCTION zyluna_refresh_search_after_variant()
            RETURNS trigger LANGUAGE plpgsql AS $$
            DECLARE
                old_product_id bigint;
                new_product_id bigint;
            BEGIN
                IF TG_OP <> 'INSERT' THEN
                    old_product_id := OLD.product_id;
                END IF;

                IF TG_OP <> 'DELETE' THEN
                    new_product_id := NEW.product_id;
                END IF;

                UPDATE products AS product
                SET search_tsv = zyluna_product_search_document(product)
                WHERE product.id IN (old_product_id, new_product_id);

                RETURN NULL;
            END;
            $$;

            CREATE FUNCTION zyluna_refresh_search_after_category()
            RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN
                    PERFORM 1 FROM categories WHERE id = NEW.parent_id FOR SHARE;
                END IF;

                UPDATE products AS product
                SET search_tsv = zyluna_product_search_document(product)
                WHERE product.category_id = NEW.id
                   OR product.category_id IN (SELECT id FROM categories WHERE parent_id = NEW.id);

                RETURN NULL;
            END;
            $$;

            CREATE TRIGGER zyluna_product_search_fields
            BEFORE INSERT OR UPDATE OF name, description, use_cases, search_aliases, category_id ON products
            FOR EACH ROW EXECUTE FUNCTION zyluna_set_product_search_document();

            CREATE TRIGGER zyluna_product_search_variants
            AFTER INSERT OR DELETE OR UPDATE OF product_id, name, is_active ON product_variants
            FOR EACH ROW EXECUTE FUNCTION zyluna_refresh_search_after_variant();

            CREATE TRIGGER zyluna_product_search_categories
            AFTER UPDATE OF name, parent_id ON categories
            FOR EACH ROW
            WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.parent_id IS DISTINCT FROM NEW.parent_id)
            EXECUTE FUNCTION zyluna_refresh_search_after_category();

            UPDATE products AS product
            SET search_tsv = zyluna_product_search_document(product);
            SQL);
    }

    public function down(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS zyluna_product_search_categories ON categories;
            DROP TRIGGER IF EXISTS zyluna_product_search_variants ON product_variants;
            DROP TRIGGER IF EXISTS zyluna_product_search_fields ON products;
            DROP FUNCTION IF EXISTS zyluna_refresh_search_after_category();
            DROP FUNCTION IF EXISTS zyluna_refresh_search_after_variant();
            DROP FUNCTION IF EXISTS zyluna_set_product_search_document();
            DROP FUNCTION IF EXISTS zyluna_product_search_document(products);

            UPDATE products
            SET search_tsv = to_tsvector('pg_catalog.simple', concat_ws(' ', name, description, use_cases, search_aliases));
            SQL);
    }
};
