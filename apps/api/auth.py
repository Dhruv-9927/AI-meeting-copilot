from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from database import supabase
 
bearer = HTTPBearer(auto_error=False)
 
def current_user(c: HTTPAuthorizationCredentials = Depends(bearer)):
    if not c:
        raise HTTPException(401, 'Missing access token')
    try:
        user = supabase.auth.get_user(c.credentials).user
    except Exception:
        raise HTTPException(401, 'Invalid access token')
    if not user:
        raise HTTPException(401, 'Invalid access token')
    return user
