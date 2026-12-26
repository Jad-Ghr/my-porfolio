pipeline {
    agent any

    options {
        disableConcurrentBuilds()
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Test') {
            steps {
                sh 'node --version && npm ci && npm test'
            }
        }

        stage('Build') {
            steps {
                sh 'npm run build'
            }
        }

        stage('Deploy') {
            steps {
                sh '''
                    set -eu

                    rsync -az --delete \
                        --exclude '.git' \
                        --exclude 'node_modules' \
                        --exclude 'frontend/dist' \
                        -e "ssh -i ~/.ssh/id_rsa -o StrictHostKeyChecking=accept-new" \
                        ./ vagrant@192.168.56.10:/opt/portfolio/

                    ssh -i ~/.ssh/id_rsa -o StrictHostKeyChecking=accept-new \
                        vagrant@192.168.56.10 \
                        'cd /opt/portfolio && bash infrastructure/deploy.sh'
                '''
            }
        }
    }
}