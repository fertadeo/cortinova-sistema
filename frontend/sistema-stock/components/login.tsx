"use client";
import "../styles/globals.css";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Spinner } from "@heroui/react";
import Link from "next/link";
import { evaluateSession, persistSession, SESSION_EXPIRED_MESSAGE } from "@/lib/session";

export const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const status = evaluateSession();
    if (status === "valid") {
      router.replace("/home");
      return;
    }
    setSessionExpired(status === "expired");
    setSessionReady(true);
  }, [router]);

  const validateEmail = (email: string) => {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  };

  const handleSubmit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError("Por favor, completa todos los campos.");
      return;
    }

    if (!validateEmail(email)) {
      setError("Por favor, ingresa un correo electrónico válido.");
      return;
    }

    setLoading(true);

    // Simula una demora de 2 segundos antes de realizar la petición
    setTimeout(async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email, password }),
        });

        const data = await response.json();

        if (!response.ok) {
          setError(data.message || "Credenciales incorrectas. Intenta de nuevo.");
          setLoading(false); // Desactiva el spinner si hay error
        } else {
          persistSession(data.token);

          // Mantén el spinner y redirige
          router.push("/home");
        }
      } catch (err) {
        setError("Ocurrió un error. Intenta de nuevo más tarde.");
        setLoading(false); // Desactiva el spinner si hay error
      }
    }, 2000); // Simula la demora de 2 segundos
  };

  if (!sessionReady) {
    return <section className="h-screen bg-white" />;
  }

  return (
    <section className="flex flex-col items-center h-screen font-serif antialiased md:flex-row">
      <div className="relative hidden w-full h-screen lg:block md:w-1/2 xl:w-2/3">
        <Image
          src="/images/portrait-cortinova2.jpg"
          alt="Background Empresa"
          fill
          objectFit="cover"
          style={{
            objectPosition: "30% 80%",
          }}
          priority
        />
      </div>


      <div className="relative flex flex-col items-center justify-center w-full h-screen px-6 bg-white md:max-w-md lg:max-w-full md:w-1/2 xl:w-1/3 lg:px-16 xl:px-12">
        <div className="absolute transform -translate-x-1/2 -translate-y-1/2 w-72 h-72 left-1/2 top-[16%]">
          <Image
            src="/images/logo-removebg-preview.png"
            alt="Logo"
            layout="fill"
            objectFit="contain"
            priority
          />
        </div>

        <div className="w-full mt-16">
                     <h1 className="mt-12 text-2xl font-bold leading-tight text-center text-gray-800">
             Inicia sesión en tu cuenta
           </h1>

          {sessionExpired && (
            <div
              className="px-4 py-3 mt-4 text-green-800 bg-green-100 border border-green-600 rounded"
              role="status"
            >
              {SESSION_EXPIRED_MESSAGE}
            </div>
          )}

          {error && (
            <div className="px-4 py-3 mt-4 text-red-700 bg-red-100 border border-red-400 rounded">
              {error}
            </div>
          )}

          <form className="mt-6" onSubmit={handleSubmit}>
            <div>
                             <label htmlFor="email" className="block text-gray-800">
                 Correo Electrónico
               </label>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               <input
                     type="email"
                     id="email"
                     placeholder="Ingresa tu correo electrónico"
                     className="w-full px-4 py-3 mt-2 border border-gray-300 rounded-lg bg-white text-gray-800 focus:border-yellow-500 focus:outline-none [&:-webkit-autofill]:bg-white [&:-webkit-autofill]:text-gray-800 [&:-webkit-autofill]:shadow-[0_0_0_30px_white_inset] [&:-webkit-autofill]:[-webkit-text-fill-color:theme(colors.gray.800)]"
                     value={email}
                     onChange={(e) => setEmail(e.target.value)}
                     required
                   />
            </div>

            <div className="mt-4">
                             <label htmlFor="password" className="block text-gray-800">
                 Contraseña
               </label>
              <div className="relative mt-2">
                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  placeholder="Ingresa tu contraseña"
                  minLength={6}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg bg-white text-gray-800 focus:border-yellow-500 focus:outline-none [&:-webkit-autofill]:bg-white [&:-webkit-autofill]:text-gray-800 [&:-webkit-autofill]:shadow-[0_0_0_30px_white_inset] [&:-webkit-autofill]:[-webkit-text-fill-color:theme(colors.gray.800)]"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-700"
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="w-5 h-5"
                    >
                      <path d="M2 2l20 20" />
                      <path d="M10.58 10.58a2 2 0 102.83 2.83" />
                      <path d="M9.36 5.37A10.94 10.94 0 0112 5c5.05 0 9.27 3.11 10.5 7.5a11.1 11.1 0 01-2.32 4.36" />
                      <path d="M6.24 6.24A11.12 11.12 0 001.5 12.5a11.1 11.1 0 003.67 5.06" />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="w-5 h-5"
                    >
                      <path d="M1.5 12.5C2.73 8.11 6.95 5 12 5s9.27 3.11 10.5 7.5c-1.23 4.39-5.45 7.5-10.5 7.5S2.73 16.89 1.5 12.5z" />
                      <circle cx="12" cy="12.5" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="hidden mt-2 text-right">
                             <Link
                 href="/recuperar-password"
                 className="text-sm font-semibold text-gray-800 hover:text-yellow-600"
               >
                 ¿Olvidaste tu contraseña?
               </Link>
            </div>

            <button
              type="submit"
              className="w-full px-4 py-3 mt-6 font-semibold text-white transition duration-300 bg-yellow-600 rounded-lg hover:bg-yellow-500"
              disabled={loading}
            >
              {loading ? <Spinner color="white" size="sm" /> : "Iniciar Sesión"}
            </button>
          </form>

          <hr className="w-full my-6 border-gray-300" />

          <button
            disabled={true} // Deshabilitado
            type="button"
            className="flex items-center justify-center w-full px-4 py-3 font-semibold text-gray-500 transition duration-300 bg-gray-200 border border-gray-300 rounded-lg cursor-not-allowed"
          >
            <svg
              className="w-6 h-6 mr-4"
              viewBox="0 0 48 48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M44.5 20H24v8.5h11.8C34.7 33.9 30.1 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l6.4-6.4C34.6 4.1 29.6 2 24 2 11.8 2 2 11.8 2 24s9.8 22 22 22c11 0 21-8 21-22 0-1.3-.2-2.7-.5-4z"
                fill="#D1D5DB"
              />
              <path d="M0 11l17 13 7-6.1L48 14V0H0z" fill="#9CA3AF" />
              <path d="M0 37l30-23 7.9 1L48 0v48H0z" fill="#6B7280" />
              <path d="M48 48L17 24l-4-3 35-10z" fill="#4B5563" />
            </svg>
            Iniciar sesión con Google
          </button>

          <p className="hidden mt-8 text-center">
            ¿Necesitas una cuenta?{" "}
            <Link
              href="#"
              className="font-semibold text-yellow-600 hover:text-yellow-500"
            >
              Regístrate
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
};
