Vagrant.configure("2") do |config|
  config.vm.synced_folder ".", "/vagrant", type: "virtualbox"

  config.vm.define "portfolio-vm1", primary: true do |vm1|
    vm1.vm.box = "bento/ubuntu-24.04"
    vm1.vm.hostname = "portfolio-web"
    vm1.vm.network "private_network", ip: "192.168.56.10"
    vm1.vm.network "forwarded_port", guest: 8080, host: 8080, host_ip: "127.0.0.1"

    vm1.vm.provider "virtualbox" do |vb|
      vb.name = "portfolio-vm1"
      vb.memory = "2048"
      vb.cpus = 2
    end

    vm1.vm.provision "shell", path: "infrastructure/vm1-vagrant-provision.sh"
  end

  config.vm.define "portfolio-vm2" do |vm2|
    vm2.vm.box = "bento/ubuntu-24.04"
    vm2.vm.hostname = "portfolio-management"
    vm2.vm.network "private_network", ip: "192.168.56.11"
    vm2.vm.network "forwarded_port", guest: 8080, host: 8081, host_ip: "127.0.0.1"
    vm2.vm.network "forwarded_port", guest: 3000, host: 3000, host_ip: "127.0.0.1"
    vm2.vm.network "forwarded_port", guest: 9090, host: 9090, host_ip: "127.0.0.1"

    vm2.vm.provider "virtualbox" do |vb|
      vb.name = "portfolio-vm2"
      vb.memory = "3072"
      vb.cpus = 2
    end

    vm2.vm.provision "shell", path: "infrastructure/vm2-vagrant-provision.sh"
  end
end
