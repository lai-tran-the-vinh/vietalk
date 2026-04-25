import { Avatar } from 'antd';
import { Outlet, useNavigate, useMatch } from 'react-router';
import { MessageOutlined, UserOutlined } from '@ant-design/icons';
import useAuthenticationStore from '@/stores/authentication.store';

const AppLayout: React.FC = () => {
    const navigate = useNavigate();
    const isChat = useMatch('/chat') !== null;
    const isFriends = useMatch('/friends') !== null;
    const user = useAuthenticationStore((store) => store.user);

    return (
        <div className="flex h-screen w-full overflow-hidden">
            <div className="shrink-0 w-65 bg-white border-r border-gray-300">
                <div className="flex flex-col items-center mt-10 cursor-pointer">
                    <Avatar
                        size={40}
                        src={user?.avatar}
                        icon={<UserOutlined />}
                        alt="Anh dai dien"
                    />
                    <div className="mt-30 flex flex-col gap-8 items-center">
                        <div
                            className={`px-14 text-xl py-10 cursor-pointer text-primary border-primary/20 rounded-md ${isChat ? 'bg-primary/15' : ''}`}
                            onClick={() => navigate('/chat')}
                        >
                            <MessageOutlined />
                        </div>

                        <div
                            className={`px-14 text-xl py-10 cursor-pointer text-primary border-primary/20 rounded-md ${isFriends ? 'bg-primary/15' : ''}`}
                            onClick={() => navigate('/friends')}
                        >
                            <UserOutlined />
                        </div>
                    </div>
                </div>
            </div>
            <div className="flex-1 min-w-0 h-full">
                <Outlet />
            </div>
        </div>
    );
};

export default AppLayout;
