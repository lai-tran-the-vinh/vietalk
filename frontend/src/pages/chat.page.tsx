import { Layout, Input, Flex } from 'antd';
import {
    SearchOutlined,
    UserAddOutlined,
    UsergroupAddOutlined,
} from '@ant-design/icons';

const Chat = () => {
    const { Content, Sider } = Layout;
    return (
        <Layout>
            <Sider
                width={300}
                className="h-screen border border-gray-300 bg-white!"
            >
                {/* Sidebar header */}
                <Flex
                    align="center"
                    className="border-b border-gray-300 px-10! py-8!"
                >
                    <Input
                        placeholder="Tìm kiếm"
                        prefix={<SearchOutlined />}
                        variant="filled"
                        className="mr-4! h-32!"
                    />
                    <UserAddOutlined className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500!" />
                    <UsergroupAddOutlined className="hover:bg-gray-100 cursor-pointer p-10 rounded-xl! text-gray-500!" />
                </Flex>

                {/* Sidebar body */}
                <Flex></Flex>

                {/* Sidebar footer */}
                <Flex></Flex>
            </Sider>

            <Content className="h-screen lg:w-full bg-white!">
                Chat Area
            </Content>
        </Layout>
    );
};

export default Chat;
