import { Navigate, Outlet } from 'react-router'
import { useAuthenticationStore } from '@/stores/authentication.store'

const ProtectedRoute = () => {
    const { accessToken, user, loading } = useAuthenticationStore()

    if (!accessToken) {
        return <Navigate to='/signin' replace />
    }

    return (
        <Outlet></Outlet>
    )
}

export default ProtectedRoute