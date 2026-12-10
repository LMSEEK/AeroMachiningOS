import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/auth/Login.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/',
    component: () => import('../layouts/MainLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'Dashboard',
        component: () => import('../views/dashboard/Dashboard.vue'),
      },
      {
        path: 'master-data/customers',
        name: 'Customers',
        component: () => import('../views/master-data/customers/Customers.vue'),
      },
      {
        path: 'master-data/materials',
        name: 'Materials',
        component: () => import('../views/master-data/materials/Materials.vue'),
      },
      {
        path: 'master-data/equipment',
        name: 'Equipment',
        component: () => import('../views/master-data/equipment/Equipment.vue'),
      },
      {
        path: 'master-data/suppliers',
        name: 'Suppliers',
        component: () => import('../views/master-data/suppliers/Suppliers.vue'),
      },
      {
        path: 'master-data/products',
        name: 'Products',
        component: () => import('../views/master-data/products/Products.vue'),
      },
      {
        path: 'rfqs',
        name: 'Rfqs',
        component: () => import('../views/rfq/Rfqs.vue'),
      },
      {
        path: 'quotes',
        name: 'Quotes',
        component: () => import('../views/quote/Quotes.vue'),
      },
      {
        path: 'sales-orders',
        name: 'SalesOrders',
        component: () => import('../views/sales-order/SalesOrders.vue'),
      },
      {
        path: 'production',
        name: 'Production',
        component: () => import('../views/production/Production.vue'),
      },
      {
        path: 'quality',
        name: 'Quality',
        component: () => import('../views/quality/Quality.vue'),
      },
      {
        path: 'inventory',
        name: 'Inventory',
        component: () => import('../views/inventory/Inventory.vue'),
      },
      {
        path: 'purchase',
        name: 'Purchase',
        component: () => import('../views/purchase/Purchase.vue'),
      },
      {
        path: 'outsourcing',
        name: 'Outsourcing',
        component: () => import('../views/outsourcing/Outsourcing.vue'),
      },
      {
        path: 'shipments',
        name: 'Shipments',
        component: () => import('../views/shipment/Shipments.vue'),
      },
      {
        path: 'finance',
        name: 'Finance',
        component: () => import('../views/finance/Finance.vue'),
      },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export function authGuard(to: any, _from: any, next: any): void {
  const token = localStorage.getItem('access_token')
  const requiresAuth = to.matched.some((record: any) => record.meta.requiresAuth !== false)

  if (requiresAuth && !token) {
    next('/login')
  } else if (to.path === '/login' && token) {
    next('/')
  } else {
    next()
  }
}

router.beforeEach(authGuard)

export default router
