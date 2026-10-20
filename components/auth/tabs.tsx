"use client";

import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import { cn } from "cn";
import Login from "./login";
import Register from "./register";

const tabClassName = ({ selected }: { selected: boolean }) =>
  cn(
    "flex-1 cursor-pointer p-2 text-center uppercase transition-colors",
    selected
      ? "bg-foreground text-background"
      : "text-foreground hover:bg-foreground/10",
  );

const AuthTabs = () => {
  return (
    <main className="flex min-h-screen items-start justify-center px-4 pt-24 pb-24">
      <div className="w-full max-w-md">
        <TabGroup>
          <TabList className="flex border border-b-0 border-foreground/20">
            <Tab className={tabClassName}>login</Tab>
            <Tab className={tabClassName}>register</Tab>
          </TabList>
          <TabPanels className="border border-foreground/20 p-6">
            <TabPanel className="focus:outline-none">
              <Login />
            </TabPanel>
            <TabPanel className="focus:outline-none">
              <Register />
            </TabPanel>
          </TabPanels>
        </TabGroup>
      </div>
    </main>
  );
};

export default AuthTabs;
