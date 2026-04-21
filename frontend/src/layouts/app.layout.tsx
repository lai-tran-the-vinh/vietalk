import { MessageOutlined, UserOutlined } from "@ant-design/icons";
import { Avatar, Layout } from "antd";
import { Outlet, useLocation, useNavigate } from "react-router";
import useAuthenticationStore from "@/stores/authentication.store";

const AppLayout: React.FC = () => {
    const user = useAuthenticationStore((store) => store.user);
    const location = useLocation();
    const navigate = useNavigate();
    const isChat = location.pathname === '/chat';
    const isFriends = location.pathname === '/friends';
    return <Layout>
        <div className="h-screen w-60">
            <div className="flex flex-col items-center mt-10 cursor-pointer">
                <Avatar
                    size={40}
                    src={user?.avatar}
                    icon={<UserOutlined />}
                    alt="Anh dai dien"
                />
                <div className="mt-60 flex flex-col gap-20 items-center">
                    {/* Các biểu tượng trò chuyện, bạn bè, kiểm tra nếu route là /chat thì highlight biểu tượng trò chuyện, còn /friends thì là bạn bè */}
                    <MessageOutlined 
                        className={`cursor-pointer! ${isChat ? 'text-blue-500!' : ''}`} 
                        onClick={() => navigate('/chat')} 
                    />
                    <UserOutlined 
                        className={`cursor-pointer! ${isFriends ? 'text-blue-500!' : ''}`} 
                        onClick={() => navigate('/friends')} 
                    />
                </div>
            </div>
        </div>
        <Outlet></Outlet>
    </Layout>
};

export default AppLayout;