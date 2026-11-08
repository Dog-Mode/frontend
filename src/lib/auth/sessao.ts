/**
 * Access token for the gateway (Authorization: Bearer, contracts/identity.md in DogMode).
 *
 * The Cognito login in the browser is card F7 of the DogMode Kanban. Until it lands, there is no
 * session: the API adapter sends no token and the gateway answers 401, which the screens show as
 * "entre novamente". Mock mode never calls the gateway. Plugging F7 in means implementing this
 * function (and refresh/logout) without touching the adapters.
 */
export async function obterToken(): Promise<string | null> {
  return null;
}
