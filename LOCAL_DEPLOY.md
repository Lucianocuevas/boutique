# Guía de Despliegue Local e Integraciones

Esta aplicación está preparada para ejecutarse tanto en la nube como en un servidor local propio (PC del local, mini-server o Docker) utilizando **PostgreSQL** como base de datos relacional y autenticación con Google (Firebase Auth).

> **Nota sobre la base de datos**: La infraestructura administrada de la plataforma utiliza **PostgreSQL** (`pg` + Drizzle ORM), garantizando transacciones ACID para ventas, stock, cuentas corrientes y arqueos de caja, además de compatibilidad con despliegue local.

---

## 1. Requisitos previos para despliegue local

1. **Node.js 22+** instalado.
2. **PostgreSQL 15+** instalado localmente o ejecutándose en Docker:
   ```bash
   docker run -d --name boutique-postgres \
     -e POSTGRES_USER=boutique_admin \
     -e POSTGRES_PASSWORD=tu_clave_segura \
     -e POSTGRES_DB=boutique_pos \
     -p 5432:5432 \
     postgres:16
   ```

---

## 2. Variables de entorno locales

Cree un archivo `.env` en la raíz del proyecto (no lo suba a repositorios públicos):

```env
PORT=3000
NODE_ENV=production

# Conexión PostgreSQL local
SQL_HOST=127.0.0.1
SQL_DB_NAME=boutique_pos
SQL_USER=boutique_admin
SQL_PASSWORD=tu_clave_segura
SQL_ADMIN_USER=boutique_admin
SQL_ADMIN_PASSWORD=tu_clave_segura
```

---

## 3. Inicializar el esquema y compilar

```bash
# 1. Instalar dependencias
npm install

# 2. Crear / actualizar las tablas en PostgreSQL
npx drizzle-kit push --config=src/db/drizzle.config.ts

# 3. Compilar el frontend para producción
npm run build

# 4. Iniciar el servidor completo (API + App web en puerto 3000)
npm start
```

Luego abra `http://localhost:3000` desde cualquier navegador o tablet conectada a la red Wi-Fi del local.

---

## 4. Respaldos en la Nube y Exportación

- Desde **Ajustes > Respaldo en la Nube**, puede generar puntos de restauración históricos en la base de datos y recuperar el estado completo en un clic.
- También puede descargar y restaurar archivos JSON portables en cualquier momento.

---

## 5. Conexión de App Móvil y Sistemas de Contabilidad

En **Ajustes > Integración App Móvil y Contabilidad**, genere una llave API (`X-API-Key`) con permisos de **solo lectura** o **lectura y escritura**.

### Endpoints principales (`/api/v1`)

| Método | Ruta | Uso |
| :--- | :--- | :--- |
| `GET` | `/api/v1/openapi.json` | Especificación OpenAPI 3.0 para clientes móviles / Swagger |
| `GET` | `/api/v1/summary` | Métricas del local, alertas de stock y cuentas a cobrar/pagar |
| `GET` / `POST` | `/api/v1/products` | Consultar o cargar prendas desde la app móvil |
| `GET` | `/api/v1/customers` | Cartera de clientes y saldos unificados |
| `GET` | `/api/v1/customers/:id/ledger` | Movimientos de cuenta corriente por cliente |
| `GET` / `POST` | `/api/v1/sales` | Historial o registro de ventas desde móvil |
| `GET` | `/api/v1/accounting/journal` | Asientos contables Debe/Haber discriminados por socio (JSON) |
| `GET` | `/api/v1/accounting/export?format=csv` | Libro Diario en CSV compatible con Excel y sistemas contables |

### Ejemplo de llamada desde App Móvil (React Native / Flutter / Android)

```http
GET http://localhost:3000/api/v1/summary
X-API-Key: bc_live_tu_llave_generada
```
