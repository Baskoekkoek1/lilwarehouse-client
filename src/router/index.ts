import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "../stores/auth";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/login",
      name: "Login",
      component: () => import("../components/auth/LoginModal/LoginModal.vue"),
      props: { loginOpen: true },
      meta: { public: true },
    },
    {
      path: "/",
      name: "Inventory",
      component: () => import("../views/InventoryView/InventoryView.vue"),
      meta: { public: false },
    },
  ],
});

router.beforeEach((to) => {
  const auth = useAuthStore();

  if (!to.meta.public && !auth.isAuthenticated) {
    return {
      name: "Login",
      query: to.fullPath !== "/" ? { redirect: to.fullPath } : undefined,
    };
  }

  if (to.name === "Login" && auth.isAuthenticated) {
    return { path: "/" };
  }
});

export default router;
