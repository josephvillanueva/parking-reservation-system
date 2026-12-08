FROM node:22-alpine

WORKDIR /app

RUN npm install --global pm2

COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

COPY . .

RUN yarn build

EXPOSE 80

USER node

CMD ["pm2-runtime", "npm", "--", "start"]
