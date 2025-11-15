import { JwtPayload } from 'jsonwebtoken';

export interface CustomJwtPayloadInterface extends JwtPayload {
    userId: string;
}
