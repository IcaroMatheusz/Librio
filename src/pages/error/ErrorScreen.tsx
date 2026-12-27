import { Link } from "react-router-dom";

import { ConfusedWizard } from "../../components/Brand";
import { buttonClass } from "../../ui/styles";

export default function ErrorScreen() {
  return (
    <main className="flex h-[calc(100dvh-var(--titlebar))] flex-col items-center justify-center px-6 text-center">
      <ConfusedWizard className="mb-5 w-48" />
      <h1 className="text-3xl font-extrabold tracking-tight">Esta página saiu da história</h1>
      <p className="mt-3 max-w-md text-soft">O endereço não existe ou mudou de lugar.</p>
      <Link to="/library" className={`${buttonClass("primary")} mt-6`}>
        Ir para a estante
      </Link>
    </main>
  );
}
