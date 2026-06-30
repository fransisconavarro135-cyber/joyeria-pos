import sqlite3
import os
from werkzeug.security import generate_password_hash, check_password_hash

class Database:
    def __init__(self, db_path='joyeria.db'):
        self.db_path = db_path
        self.init_db()

    def get_connection(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def init_db(self):
        # Verificar si la base de datos ya contiene tablas
        db_is_new = not os.path.exists(self.db_path)
        
        conn = self.get_connection()
        cursor = conn.cursor()
        
        # Leer y ejecutar el esquema
        schema_path = os.path.join(os.path.dirname(__file__), 'schema.sql')
        if os.path.exists(schema_path):
            with open(schema_path, 'r', encoding='utf-8') as f:
                cursor.executescript(f.read())
            conn.commit()

        # Si es base de datos nueva o no hay usuarios, insertar los por defecto
        cursor.execute("SELECT COUNT(*) FROM users")
        if cursor.fetchone()[0] == 0:
            # Crear administrador por defecto
            admin_pwd = generate_password_hash("admin123")
            cursor.execute(
                "INSERT INTO users (username, password_hash, name, role) VALUES (?, ?, ?, ?)",
                ("admin", admin_pwd, "Administrador Sistema", "admin")
            )
            # Crear cajero por defecto
            cajero_pwd = generate_password_hash("cajero123")
            cursor.execute(
                "INSERT INTO users (username, password_hash, name, role) VALUES (?, ?, ?, ?)",
                ("cajero", cajero_pwd, "Cajero Turno", "cashier")
            )
            conn.commit()
            print("Base de datos inicializada con usuarios por defecto.")
            
        # Asegurar que todas las configuraciones por defecto existan
        default_settings = [
            ("store_name", "La Central"),
            ("store_subtitle", "JOYERÍA Y TALLER"),
            ("store_address", "Av. Principal #100"),
            ("store_phone", "555-123-4567"),
            ("ticket_footer", "Conserve este comprobante. Las piezas compradas no tienen cambios ni devoluciones después de 7 días."),
            ("order_footer", "Todo encargo requiere anticipo mínimo del 30%. Si se cancela el trabajo, se retendrá un cargo por diseño y fundición. Los trabajos de taller tienen garantía de hechura.")
        ]
        for key, val in default_settings:
            cursor.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (key, val))
        conn.commit()
            
        # Inicializar productos de prueba si la tabla está vacía
        cursor.execute("SELECT COUNT(*) FROM products")
        if cursor.fetchone()[0] == 0:
            test_products = [
                ("750102030405", "Anillo de Boda Oro 14K", "Argolla clásica de matrimonio estilo media caña", "Anillos", 4.50, "Oro 14K", 6500.0, 5),
                ("750102030406", "Cadena de Oro Italiano 18K", "Cadena de oro amarillo de 50 cm tejido Figaro", "Cadenas", 12.80, "Oro 18K", 22000.0, 2),
                ("750102030407", "Pulsera Esclava de Plata 925", "Esclava de plata ley .925 para caballero con placa", "Pulseras", 15.20, "Plata 925", 1800.0, 10),
                ("750102030408", "Reloj Elegante de Acero", "Reloj cronógrafo de vestir con extensible de acero inoxidable", "Relojes", 110.00, "Acero", 4500.0, 3),
                ("750102030409", "Dije de Cruz Oro Blanco 14K", "Cruz pequeña tallada de oro blanco con detalles facetados", "Dijes", 2.10, "Oro Blanco 14K", 3200.0, 4),
                ("750102030410", "Aretes de Broquel Oro 14K", "Broqueles tipo flor de oro amarillo de 14 quilates con zirconia", "Aretes", 1.50, "Oro 14K", 2100.0, 8)
            ]
            cursor.executemany(
                "INSERT INTO products (barcode, name, description, category, weight_gr, metal, price, stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                test_products
            )
            conn.commit()
            print("Productos de prueba inicializados en el inventario.")
            
        # Backfill product_movements if empty
        cursor.execute("SELECT COUNT(*) FROM product_movements")
        if cursor.fetchone()[0] == 0:
            # 1. Backfill initial stocks for existing products
            cursor.execute("SELECT id, stock, created_at FROM products")
            prods = cursor.fetchall()
            for p in prods:
                pid = p['id']
                current_stock = p['stock']
                created_at = p['created_at']
                
                # Calculate total sold
                cursor.execute("SELECT SUM(quantity) FROM sale_items WHERE product_id = ?", (pid,))
                sold_qty = cursor.fetchone()[0] or 0
                
                initial_stock = current_stock + sold_qty
                
                cursor.execute(
                    "INSERT INTO product_movements (product_id, type, quantity, concept, date) VALUES (?, ?, ?, ?, ?)",
                    (pid, 'entrada', initial_stock, 'Inventario Inicial', created_at)
                )
            
            # 2. Backfill sale items as outputs
            cursor.execute("""
                SELECT si.product_id, si.quantity, si.sale_id, s.date 
                FROM sale_items si 
                JOIN sales s ON si.sale_id = s.id
            """)
            sales_items = cursor.fetchall()
            for si in sales_items:
                cursor.execute(
                    "INSERT INTO product_movements (product_id, type, quantity, concept, sale_id, date) VALUES (?, ?, ?, ?, ?, ?)",
                    (si['product_id'], 'salida', si['quantity'], f"Venta (Ticket #{si['sale_id']})", si['sale_id'], si['date'])
                )
            
            conn.commit()
            print("Kardex backfilled for existing products and sales.")
        
        # Migración: añadir columna card_folio si no existe
        try:
            cursor.execute("ALTER TABLE sales ADD COLUMN card_folio TEXT DEFAULT ''")
            conn.commit()
            print("Migración: columna card_folio añadida a sales.")
        except Exception:
            pass  # Ya existe la columna
        
        conn.close()

    # --- Métodos de Usuarios ---
    def authenticate_user(self, username, password):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE username = ? AND active = 1", (username,))
        user = cursor.fetchone()
        conn.close()
        
        if user and check_password_hash(user['password_hash'], password):
            return dict(user)
        return None

    def create_user(self, username, password, name, role):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            pwd_hash = generate_password_hash(password)
            cursor.execute(
                "INSERT INTO users (username, password_hash, name, role) VALUES (?, ?, ?, ?)",
                (username, pwd_hash, name, role)
            )
            conn.commit()
            return cursor.lastrowid
        except sqlite3.IntegrityError:
            return None
        finally:
            conn.close()

    def list_users(self):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT id, username, name, role, active FROM users")
        users = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return users

    def update_user(self, user_id, name, role, password=None, active=1):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            if password:
                pwd_hash = generate_password_hash(password)
                cursor.execute(
                    "UPDATE users SET name = ?, role = ?, password_hash = ?, active = ? WHERE id = ?",
                    (name, role, pwd_hash, active, user_id)
                )
            else:
                cursor.execute(
                    "UPDATE users SET name = ?, role = ?, active = ? WHERE id = ?",
                    (name, role, active, user_id)
                )
            conn.commit()
            return True
        except Exception as e:
            print("Error al actualizar usuario:", e)
            return False
        finally:
            conn.close()

    # --- Métodos de Productos (Inventario) ---
    def create_product(self, barcode, name, description, category, weight_gr, metal, price, stock):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            cursor.execute(
                "INSERT INTO products (barcode, name, description, category, weight_gr, metal, price, stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (barcode, name, description, category, weight_gr, metal, price, stock)
            )
            product_id = cursor.lastrowid
            
            cursor.execute(
                "INSERT INTO product_movements (product_id, type, quantity, concept) VALUES (?, 'entrada', ?, 'Inventario Inicial')",
                (product_id, stock)
            )
            
            conn.commit()
            return product_id
        except sqlite3.IntegrityError:
            conn.rollback()
            return None
        finally:
            conn.close()

    def list_products(self):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM products ORDER BY id DESC")
        products = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return products

    def get_product_by_barcode(self, barcode):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM products WHERE barcode = ?", (barcode,))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None

    def update_product(self, product_id, barcode, name, description, category, weight_gr, metal, price, stock):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            # Obtener stock actual antes de actualizar
            cursor.execute("SELECT stock FROM products WHERE id = ?", (product_id,))
            row = cursor.fetchone()
            if not row:
                return False
            
            old_stock = row['stock']
            diff = stock - old_stock
            
            cursor.execute(
                "UPDATE products SET barcode = ?, name = ?, description = ?, category = ?, weight_gr = ?, metal = ?, price = ?, stock = ? WHERE id = ?",
                (barcode, name, description, category, weight_gr, metal, price, stock, product_id)
            )
            
            # Registrar movimiento si cambia el stock
            if diff > 0:
                cursor.execute(
                    "INSERT INTO product_movements (product_id, type, quantity, concept) VALUES (?, 'entrada', ?, 'Ajuste / Entrada de Stock')",
                    (product_id, diff)
                )
            elif diff < 0:
                cursor.execute(
                    "INSERT INTO product_movements (product_id, type, quantity, concept) VALUES (?, 'salida', ?, 'Ajuste / Salida de Stock')",
                    (product_id, abs(diff))
                )
                
            conn.commit()
            return True
        except sqlite3.IntegrityError:
            conn.rollback()
            return False
        finally:
            conn.close()

    def delete_product(self, product_id):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            cursor.execute("DELETE FROM products WHERE id = ?", (product_id,))
            conn.commit()
            return True
        except Exception:
            return False
        finally:
            conn.close()

    # --- Métodos de Ventas (POS) ---
    def register_sale(self, user_id, items, total, payment_method, cash_received=0.0, card_received=0.0, change_given=0.0, customer_name="", card_folio=""):
        """
        items: lista de diccionarios [{'product_id': id, 'quantity': q, 'price': p}]
        """
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            # 1. Crear registro de venta
            cursor.execute(
                "INSERT INTO sales (user_id, total, payment_method, cash_received, card_received, change_given, customer_name, card_folio) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (user_id, total, payment_method, cash_received, card_received, change_given, customer_name, card_folio)
            )
            sale_id = cursor.lastrowid
            
            # 2. Registrar cada elemento y descontar del inventario
            for item in items:
                product_id = item['product_id']
                qty = item['quantity']
                price = item['price']
                subtotal = qty * price
                
                # Insertar elemento
                cursor.execute(
                    "INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)",
                    (sale_id, product_id, qty, price, subtotal)
                )
                
                # Descontar stock (validando que no quede negativo o asumiendo que se permite si no hay control estricto, pero mejor descontar directamente)
                cursor.execute(
                    "UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?",
                    (qty, product_id)
                )
                
                # Registrar movimiento de salida en kardex
                cursor.execute(
                    "INSERT INTO product_movements (product_id, type, quantity, concept, sale_id) VALUES (?, 'salida', ?, ?, ?)",
                    (product_id, qty, f"Venta (Ticket #{sale_id})", sale_id)
                )
            
            conn.commit()
            return sale_id
        except Exception as e:
            conn.rollback()
            print("Error al registrar venta:", e)
            return None
        finally:
            conn.close()

    def get_sale(self, sale_id):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.*, u.name as cashier_name 
            FROM sales s 
            JOIN users u ON s.user_id = u.id 
            WHERE s.id = ?
        """, (sale_id,))
        sale = cursor.fetchone()
        
        if not sale:
            conn.close()
            return None
            
        cursor.execute("""
            SELECT si.*, p.name as product_name, p.barcode, p.metal, p.weight_gr 
            FROM sale_items si 
            JOIN products p ON si.product_id = p.id 
            WHERE si.sale_id = ?
        """, (sale_id,))
        items = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        result = dict(sale)
        result['items'] = items
        return result

    def list_sales(self):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.*, u.name as cashier_name 
            FROM sales s 
            JOIN users u ON s.user_id = u.id 
            ORDER BY s.date DESC
        """)
        sales = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return sales

    # --- Métodos de Taller / Órdenes a Fabricar ---
    def create_custom_order(self, customer_name, customer_phone, details, metal, weight_estimated, total_price, deposit, delivery_date, created_by, payment_method="efectivo"):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            balance = total_price - deposit
            cursor.execute(
                "INSERT INTO custom_orders (customer_name, customer_phone, details, metal, weight_estimated, total_price, deposit, balance, delivery_date, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (customer_name, customer_phone, details, metal, weight_estimated, total_price, deposit, balance, delivery_date, created_by)
            )
            order_id = cursor.lastrowid
            
            # Registrar primer abono/anticipo si es mayor a 0
            if deposit > 0:
                cursor.execute(
                    "INSERT INTO custom_order_payments (order_id, amount, payment_method) VALUES (?, ?, ?)",
                    (order_id, deposit, payment_method)
                )
            
            conn.commit()
            return order_id
        except Exception as e:
            print("Error al crear orden personalizada:", e)
            return None
        finally:
            conn.close()

    def list_custom_orders(self):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT co.*, u.name as creator_name 
            FROM custom_orders co 
            JOIN users u ON co.created_by = u.id 
            ORDER BY co.order_date DESC
        """)
        orders = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return orders

    def get_custom_order(self, order_id):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT co.*, u.name as creator_name 
            FROM custom_orders co 
            JOIN users u ON co.created_by = u.id 
            WHERE co.id = ?
        """, (order_id,))
        order = cursor.fetchone()
        
        if not order:
            conn.close()
            return None
            
        cursor.execute("SELECT * FROM custom_order_payments WHERE order_id = ? ORDER BY date DESC", (order_id,))
        payments = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        result = dict(order)
        result['payments'] = payments
        return result

    def add_custom_order_payment(self, order_id, amount, payment_method):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            # 1. Registrar pago
            cursor.execute(
                "INSERT INTO custom_order_payments (order_id, amount, payment_method) VALUES (?, ?, ?)",
                (order_id, amount, payment_method)
            )
            
            # 2. Actualizar anticipo y saldo en la orden principal
            cursor.execute("SELECT total_price, deposit FROM custom_orders WHERE id = ?", (order_id,))
            row = cursor.fetchone()
            if row:
                total_price = row['total_price']
                new_deposit = row['deposit'] + amount
                new_balance = total_price - new_deposit
                
                cursor.execute(
                    "UPDATE custom_orders SET deposit = ?, balance = ? WHERE id = ?",
                    (new_deposit, new_balance, order_id)
                )
                conn.commit()
                return True
            return False
        except Exception as e:
            conn.rollback()
            print("Error al registrar abono:", e)
            return False
        finally:
            conn.close()

    def update_custom_order_status(self, order_id, status):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            cursor.execute("UPDATE custom_orders SET status = ? WHERE id = ?", (status, order_id))
            conn.commit()
            return True
        except Exception as e:
            print("Error al actualizar estado de orden:", e)
            return False
        finally:
            conn.close()

    # --- Métodos de Reportes (Estadísticas Locales) ---
    def get_sales_summary(self):
        conn = self.get_connection()
        cursor = conn.cursor()
        
        # Total acumulado y número de ventas
        cursor.execute("SELECT SUM(total), COUNT(id) FROM sales")
        sales_tot, sales_count = cursor.fetchone()
        sales_tot = sales_tot or 0.0
        
        # Ventas de hoy
        cursor.execute("SELECT SUM(total), COUNT(id) FROM sales WHERE date(date) = date('now', 'localtime')")
        today_tot, today_count = cursor.fetchone()
        today_tot = today_tot or 0.0
        
        # Abonos de taller (hoy y total)
        cursor.execute("SELECT SUM(amount) FROM custom_order_payments")
        workshop_tot = cursor.fetchone()[0] or 0.0
        
        cursor.execute("SELECT SUM(amount) FROM custom_order_payments WHERE date(date) = date('now', 'localtime')")
        workshop_today = cursor.fetchone()[0] or 0.0

        # Total contratado en taller (valor total de las piezas mandadas a fabricar)
        cursor.execute("SELECT SUM(total_price) FROM custom_orders")
        workshop_contracted = cursor.fetchone()[0] or 0.0
        
        # Saldo pendiente de cobrar en taller (excluyendo órdenes ya entregadas si se desea, o total pendiente)
        cursor.execute("SELECT SUM(balance) FROM custom_orders WHERE status != 'Entregado'")
        workshop_pending = cursor.fetchone()[0] or 0.0

        # Ventas de los últimos 7 días (para gráficos)
        cursor.execute("""
            SELECT date(date) as day, SUM(total) as val 
            FROM sales 
            WHERE date >= date('now', '-7 days', 'localtime')
            GROUP BY date(date)
            ORDER BY date(date) ASC
        """)
        last_7_days_sales = [dict(row) for row in cursor.fetchall()]
        
        # Ventas de taller de los últimos 7 días
        cursor.execute("""
            SELECT date(date) as day, SUM(amount) as val 
            FROM custom_order_payments 
            WHERE date >= date('now', '-7 days', 'localtime')
            GROUP BY date(date)
            ORDER BY date(date) ASC
        """)
        last_7_days_workshop = [dict(row) for row in cursor.fetchall()]

        # Métodos de pago (POS)
        cursor.execute("SELECT payment_method, SUM(total) as amount FROM sales GROUP BY payment_method")
        payment_methods = [dict(row) for row in cursor.fetchall()]
        
        conn.close()
        
        return {
            'total_sales': sales_tot,
            'count_sales': sales_count,
            'today_sales': today_tot,
            'today_sales_count': today_count,
            'total_workshop': workshop_tot,
            'today_workshop': workshop_today,
            'total_workshop_contracted': workshop_contracted,
            'total_workshop_pending': workshop_pending,
            'total_business_accumulated': sales_tot + workshop_tot,
            'today_business': today_tot + workshop_today,
            'last_7_days_sales': last_7_days_sales,
            'last_7_days_workshop': last_7_days_workshop,
            'payment_methods': payment_methods
        }

    def get_product_movements(self, product_id):
        conn = self.get_connection()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        
        # Obtener información del producto
        cursor.execute("SELECT name, barcode, stock, category FROM products WHERE id = ?", (product_id,))
        prod_row = cursor.fetchone()
        if not prod_row:
            conn.close()
            return None
            
        product_info = dict(prod_row)
        
        # Obtener todos los movimientos ordenados por fecha descendente
        cursor.execute("""
            SELECT * FROM product_movements 
            WHERE product_id = ? 
            ORDER BY date DESC, id DESC
        """, (product_id,))
        movements = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        return {
            'product': product_info,
            'movements': movements
        }

    def get_all_product_movements(self):
        conn = self.get_connection()
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        
        cursor.execute("""
            SELECT pm.*, p.name as product_name, p.barcode as product_barcode 
            FROM product_movements pm
            JOIN products p ON pm.product_id = p.id
            ORDER BY pm.date DESC, pm.id DESC
        """)
        movements = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return movements

    # --- Métodos de Configuración ---
    def get_settings(self):
        conn = self.get_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM settings")
        rows = cursor.fetchall()
        conn.close()
        return {row['key']: row['value'] for row in rows}

    def update_settings(self, settings_dict):
        conn = self.get_connection()
        cursor = conn.cursor()
        try:
            for key, val in settings_dict.items():
                cursor.execute(
                    "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
                    (key, val)
                )
            conn.commit()
            return True
        except Exception as e:
            print("Error al actualizar configuración:", e)
            return False
        finally:
            conn.close()
