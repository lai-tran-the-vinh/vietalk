import type { Config } from 'tailwindcss';

export default {
    theme: {
        extend: {
            fontFamily: {
                sf: ['"SF Pro Display"', 'sans-serif'],
                inter: ['Inter', 'sans-serif'],
                roboto: ['Roboto', 'sans-serif'],
            },
        },
    },
} satisfies Config;
