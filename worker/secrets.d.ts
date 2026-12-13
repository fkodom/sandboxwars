// Optional because disabled deployments do not need an inference credential.
// Set as a Worker secret only when explicitly enabling interpretation or evaluation.
interface Env {
  TYPESAFE_API_KEY?: string;
  // Separate server-side management credential; never expose to the frontend.
  ADMIN_API_KEY?: string;
}
