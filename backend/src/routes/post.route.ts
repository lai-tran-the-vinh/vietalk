import express from 'express';
import PostController from '../controllers/post.controller';

const router = express.Router();

router.get('/', PostController.getFeed);
router.get('/:postId', PostController.getPostById);
router.post('/', PostController.createPost);
router.patch('/:postId', PostController.updatePost);
router.delete('/:postId', PostController.deletePost);
router.post('/:postId/react', PostController.reactPost);
router.get('/:postId/comments', PostController.getComments);
router.post('/:postId/comments', PostController.createComment);
router.delete('/:postId/comments/:commentId', PostController.deleteComment);

export default router;
