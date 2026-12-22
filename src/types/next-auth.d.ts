import "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: string;
      /** Epoch millis of `User.sessionsValidFrom` when the token was minted. */
      sessionsValidFrom: number;
    };
  }

  interface User {
    role: string;
    /** Epoch millis of `User.sessionsValidFrom` at sign-in. */
    sessionsValidFrom: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: string;
    sessionsValidFrom: number;
  }
}
