const tokenKey = (code) => `session_token_${code}`;

export const getToken = (code) => localStorage.getItem(tokenKey(code));
export const saveToken = (code, token) => localStorage.setItem(tokenKey(code), token);
export const clearToken = (code) => localStorage.removeItem(tokenKey(code));

export const getSavedName = () => localStorage.getItem('display_name') || '';
export const saveName = (name) => localStorage.setItem('display_name', name);

export const inviteUrl = (code) => `${window.location.origin}/join/${code}`;
