import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import type { MessageTemplate } from "@shared/schema";

export function useTemplates() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    data: templates = [],
    isLoading,
    error,
  } = useQuery<MessageTemplate[]>({
    queryKey: ["templates"],
    queryFn: async () => {
      const res = await fetch(`/api/message-templates`);
      if (!res.ok) throw new Error("Failed to fetch templates");
      const json = await res.json();
      const raw = Array.isArray(json.templates) ? json.templates : [];
      // Normalize Mongo documents to ensure an `id` field is present
      return raw.map((t: any) => ({
        ...t,
        id: t.id ?? t._id ?? t._id?.$oid ?? t._id?.toString?.() ?? undefined,
      })) as unknown as MessageTemplate[];
    },
  });

  const createTemplateMutation = useMutation({
    mutationFn: async (templateData: Omit<MessageTemplate, "id" | "created_at">) => {
      const res = await fetch(`/api/message-templates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(templateData),
      });
      if (!res.ok) throw new Error("Failed to create template");
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
      toast({
        title: "Template Created",
        description: "New template has been added successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create template.",
        variant: "destructive",
      });
    },
  });

  const updateTemplateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string | number; data: Partial<MessageTemplate> }) => {
      const res = await fetch(`/api/message-templates/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update template");
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
      toast({
        title: "Template Updated",
        description: "Template has been updated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update template.",
        variant: "destructive",
      });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string | number) => {
      const res = await fetch(`/api/message-templates/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete template");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
      toast({
        title: "Template Deleted",
        description: "Template has been deleted successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete template.",
        variant: "destructive",
      });
    },
  });

  return {
    // Data
    templates,
    isLoading,
    error,

    // Mutations
    createTemplate: createTemplateMutation.mutate,
    updateTemplate: updateTemplateMutation.mutate,
    deleteTemplate: deleteTemplateMutation.mutate,

    // Mutation states
    isCreating: createTemplateMutation.isPending,
    isUpdating: updateTemplateMutation.isPending,
    isDeleting: deleteTemplateMutation.isPending,
  };
} 