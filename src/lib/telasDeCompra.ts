/** Telas de compra, fora do pacote da vitrine. Os mesmos `import()` servem às rotas (App) e ao adiantamento (PublicLayout). */
export const telasDeCompra = {
  carrinho: () => import('../features/cart/CartPage'),
  checkout: () => import('../features/checkout/CheckoutPage'),
  pedido: () => import('../features/checkout/SuccessPage'),
}
/** Baixa as três com a loja já na tela: o toque no carrinho abre na hora, e a tela do pedido não depende da internet depois do envio. */
export const adiantarTelasDeCompra = () => { for (const t of Object.values(telasDeCompra)) t().catch(() => undefined) }
