import Logout from '@/components/authentication/logout';
import { useAuthenticationStore } from '@/stores/authentication.store';

const Chat = () => {
    const user = useAuthenticationStore((store) => store.user);
    return (
        <div>
            {user?.username}
            <Logout />
        </div>
    );
};

export default Chat;
