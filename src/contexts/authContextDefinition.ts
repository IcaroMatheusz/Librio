import { createContext } from "react";
import type { User } from "@supabase/supabase-js";

import type { SignUpResult } from "../services/authService";

export interface AuthContextType {
  user: User | null;
  /** Conta ativa. Continua disponível sem rede, só para o acervo deste aparelho. */
  accountId: string | undefined;
  /** Leitura sem conta, apenas com arquivos deste computador. */
  isGuest: boolean;
  /** A conta foi reconhecida, mas o servidor não respondeu. */
  isOffline: boolean;
  isLoading: boolean;
  /** O link de recuperação foi aberto e aguarda a nova senha. */
  isRecovering: boolean;
  initializationError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    username: string,
    email: string,
    password: string,
  ) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  enterAsGuest: () => void;
  leaveGuest: () => void;
  finishRecovery: () => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);
