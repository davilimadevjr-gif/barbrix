const clientToken = import.meta.env["VITE_PAYMENTS_CLIENT_TOKEN"] as string | undefined;

export function PaymentTestModeBanner() {
  if (!clientToken) {
    return (
      <div className="mb-4 w-full rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2 text-center text-sm">
        A cobrança real ainda não está configurada. Conclua a ativação do Stripe para receber pagamentos.
      </div>
    );
  }
  if (clientToken.startsWith("pk_test_")) {
    return (
      <div className="mb-4 w-full rounded-xl border border-warning/40 bg-warning/10 px-4 py-2 text-center text-sm">
        Pagamentos na prévia estão em modo de teste. Use o cartão 4242 4242 4242 4242.{" "}
        <a
          href="https://docs.lovable.dev/features/payments#test-and-live-environments"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium underline"
        >
          Saiba mais
        </a>
      </div>
    );
  }
  return null;
}
