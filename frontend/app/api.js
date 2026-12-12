export async function api(path, body, method, blob = false) {
  const form = body instanceof FormData;
  const res = await fetch((process.env.NEXT_PUBLIC_API || 'http://127.0.0.1:8000') + path, {
    method: method || (body ? 'POST' : 'GET'),
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'X-Dashgen': '1',
      ...(sessionStorage.workspace ? {
        'X-Organization': sessionStorage.workspace
      } : {}),
      ...(!form && body ? {
        'Content-Type': 'application/json'
      } : {})
    },
    body: form ? body : body ? JSON.stringify(body) : undefined
  });
  if (res.status === 401 && path !== '/me' && path !== '/login') location.reload();
  if (res.status === 403 && sessionStorage.workspace && path === '/me') {
    sessionStorage.removeItem('workspace');
    location.reload();
  }
  if (!res.ok) {
    let detail = (await res.json().catch(() => ({}))).detail;
    throw Error(typeof detail === 'string' ? detail : detail?.[0]?.msg || 'Request failed (' + res.status + ').');
  }
  return blob ? res.blob() : res.json();
}
export function download(blob, name) {
  let link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export const jsonFile = d => download(new Blob([JSON.stringify(d, null, 2)], {
  type: 'application/json'
}), 'template.json');
export const date = t => new Date(t * 1000).toLocaleString();
